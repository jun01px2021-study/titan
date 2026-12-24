// Staff take a saved MvM run off the records, or put one back (#1831). The run
// is kept with its mark: the missions page shows it with "Show invalid runs".
// XP the players got for it stays theirs, and a run that counts again pays what
// it missed (#1982, ../game/presentation-gamemodes/mvm-valid-again.ts). A run
// nobody finished has only its waves, which count for the records too.
import {
	mongoose,
	NovusMissionCompletionModel,
	NovusWaveModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { payMissed } from "../game/presentation-gamemodes/mvm-valid-again";
import { clearCache } from "../stats/cache";
import { AdminError } from "./errors";
import { type LogActor, logStaffAction } from "./logs";

/** Off the records: what the row said before is kept for the way back. */
const MARK: mongoose.UpdateWithAggregationPipeline = [
	{
		$set: {
			invalid: "staff",
			unranked: "admin",
			validUnranked: "$unranked",
		},
	},
];

/** Words in `unranked` that say no more than the mark itself. */
const MARK_WORDS = ["admin", "cheats", "skipped"];

/** Back to what the row would say without the mark: another reason stays. */
const UNMARK: mongoose.UpdateWithAggregationPipeline = [
	{
		$set: {
			unranked: {
				$ifNull: [
					"$validUnranked",
					{ $cond: [{ $in: ["$unranked", MARK_WORDS] }, "", "$unranked"] },
				],
			},
		},
	},
	{ $unset: ["invalid", "invalidWave", "validUnranked"] },
];

/** One saved row of a run: of its finish, else of a wave. */
async function rowOf(
	rows: Record<string, unknown>,
	session: mongoose.ClientSession
) {
	const fields = { map: 1, popfile: 1 } as const;
	return (
		(await NovusMissionCompletionModel.findOne(rows, fields, {
			session,
		}).lean<{ map?: string; popfile?: string }>()) ??
		(await NovusWaveModel.findOne(rows, fields, {
			session,
		}).lean<{ map?: string; popfile?: string }>())
	);
}

/** POST /api/admin/mission-runs/:id/valid. `id` is the run's game. */
export async function setRunValid(
	staff: LogActor,
	id: string,
	{ reason, valid }: { reason: string; valid: boolean }
): Promise<void> {
	const sessionId = new mongoose.Types.ObjectId(id);
	await withTransaction(async (session) => {
		// A run from before the ranked rules is on no records.
		const saved = { sessionId, unranked: { $type: "string" } } as const;
		const run = await rowOf(saved, session);
		if (!run) {
			throw new AdminError(404, "RUN_NOT_FOUND", "Run not found.");
		}
		const rows = {
			...saved,
			invalid: valid ? ({ $type: "string" } as const) : null,
		} as const;
		if (!(await rowOf(rows, session))) {
			throw new AdminError(
				409,
				"RUN_UNCHANGED",
				valid ? "This run counts already." : "This run is invalid already."
			);
		}
		const change = valid ? UNMARK : MARK;
		const options = { session, updatePipeline: true } as const;
		await NovusMissionCompletionModel.updateMany(rows, change, options);
		await NovusWaveModel.updateMany(rows, change, options);
		if (valid) {
			await payMissed(sessionId, session);
		}
		await logStaffAction(
			staff,
			`marked a run of ${run.popfile || run.map} ${valid ? "valid" : "invalid"} (${id}): ${reason}`,
			{ on: { target: `mission-run:${id}` }, session }
		);
	});
	clearCache("mission-times:");
}

// Staff take a saved MvM run off the records, or put one back (#1831). The run
// is kept with its mark: the missions page shows it with "Show invalid runs".
// XP the players got for it stays theirs.
import {
	mongoose,
	NovusMissionCompletionModel,
	NovusWaveModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { clearCache } from "../stats/cache";
import { AdminError } from "./errors";
import { logStaffAction, type StaffActor } from "./logs";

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

/** Back to what the row would say without the mark. */
const UNMARK: mongoose.UpdateWithAggregationPipeline = [
	{ $set: { unranked: { $ifNull: ["$validUnranked", ""] } } },
	{ $unset: ["invalid", "invalidWave", "validUnranked"] },
];

/** POST /api/admin/mission-runs/:id/valid. `id` is the run's game. */
export async function setRunValid(
	staff: StaffActor,
	id: string,
	{ reason, valid }: { reason: string; valid: boolean }
): Promise<void> {
	const sessionId = new mongoose.Types.ObjectId(id);
	await withTransaction(async (session) => {
		const run = await NovusMissionCompletionModel.findOne(
			// A run from before the ranked rules is on no records.
			{ sessionId, unranked: { $type: "string" } },
			{ invalid: 1, map: 1, popfile: 1 },
			{ session }
		).lean<{ invalid?: string; map: string; popfile?: string }>();
		if (!run) {
			throw new AdminError(404, "RUN_NOT_FOUND", "Run not found.");
		}
		if (valid !== Boolean(run.invalid)) {
			throw new AdminError(
				409,
				"RUN_UNCHANGED",
				valid ? "This run counts already." : "This run is invalid already."
			);
		}
		const rows = {
			invalid: valid ? ({ $type: "string" } as const) : null,
			sessionId,
			unranked: { $type: "string" },
		} as const;
		const change = valid ? UNMARK : MARK;
		const options = { session, updatePipeline: true } as const;
		await NovusMissionCompletionModel.updateMany(rows, change, options);
		await NovusWaveModel.updateMany(rows, change, options);
		await logStaffAction(
			staff,
			`marked a run of ${run.popfile || run.map} ${valid ? "valid" : "invalid"} (${id}): ${reason}`,
			{ on: { target: `mission-run:${id}` }, session }
		);
	});
	clearCache("mission-times:");
}

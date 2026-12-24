// MvM runs that do not count (#1831): cheats, cash by command, god mode and the
// like. Such a run is saved like any other, with the reason and the wave it
// happened in. Its `unranked` word keeps it off the boards, out of the star
// times and out of the bonus XP, the same way as every unranked run.
import { NovusMissionCompletionModel, NovusWaveModel } from "@hype/db";
import type {
	MvmInvalidReason,
	MvmUnrankedReason,
	mvmMissionComplete,
} from "@hype/game-contract";
import type { z } from "zod";

type Payload = z.infer<(typeof mvmMissionComplete)["payload"]>;

/** The word an invalid run has in `unranked`. */
const UNRANKED_WORD: Partial<Record<MvmInvalidReason, MvmUnrankedReason>> = {
	cash: "cash",
	cheats: "cheats",
	skipped: "skipped",
	speed: "cheats",
};

/** What the words of plugins from before the reasons mean. */
const NAMED: Partial<Record<string, MvmInvalidReason>> = {
	admin: "command",
	cheats: "cheats",
	skipped: "skipped",
};

/** The fields a row has about whether its run counts. */
export interface Judged {
	invalid?: MvmInvalidReason;
	invalidWave?: number;
	unranked?: Payload["unranked"];
	/** What `unranked` is when staff call the run valid. */
	validUnranked?: string;
}

/** Whether a run counts, from what the game server says about it. */
export function judged({
	invalid,
	unranked,
}: Pick<Payload, "invalid" | "unranked">): Judged {
	if (invalid) {
		return {
			invalid: invalid.reason,
			invalidWave: invalid.wave,
			// A late start stays one: the time is not that of the whole mission.
			unranked:
				unranked === "late"
					? unranked
					: (UNRANKED_WORD[invalid.reason] ?? "admin"),
			// "admin" is what a plugin says when the run has no other reason: valid
			// again, it is ranked. The word of the same reason says no more either.
			validUnranked:
				unranked === "admin" || NAMED[unranked ?? ""] === invalid.reason
					? ""
					: (unranked ?? ""),
		};
	}
	const named = NAMED[unranked ?? ""];
	return named ? { invalid: named, unranked, validUnranked: "" } : { unranked };
}

/**
 * A wave or run every player was AFK in is nobody's (#1985): it has no rank, not
 * even when staff call it valid. Another reason stays.
 */
export const forNobody = (counts: Judged): Judged =>
	counts.validUnranked === undefined
		? { ...counts, unranked: counts.unranked || "afk" }
		: { ...counts, validUnranked: counts.validUnranked || "afk" };

/**
 * Names the reason of finished runs that were saved before the reasons. Run by
 * the hourly job `mvm-star-times`; it finds nothing once every run is done.
 */
export async function nameInvalidRuns(): Promise<{ invalid: number }> {
	let invalid = 0;
	for (const [unranked, reason] of Object.entries(NAMED)) {
		const unnamed = { invalid: null, unranked };
		// biome-ignore lint/performance/noAwaitInLoops: three words, off the request path
		const games = await NovusMissionCompletionModel.distinct("sessionId", {
			...unnamed,
			map: { $gt: "" },
			sessionId: { $type: "objectId" },
		});
		if (games.length === 0) {
			continue;
		}
		const rows = { ...unnamed, sessionId: { $in: games } };
		const change = { $set: { invalid: reason, validUnranked: "" } };
		await NovusWaveModel.updateMany(rows, change);
		await NovusMissionCompletionModel.updateMany(rows, change);
		invalid += games.length;
	}
	return { invalid };
}

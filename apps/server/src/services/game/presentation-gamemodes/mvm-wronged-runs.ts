// Runs that are invalid through us, not through their team (#1982): a command
// of ours that nobody was asked about. They count again when they are over, the
// same way as when staff call them valid.
import {
	mongoose,
	NovusMissionCompletionModel,
	NovusWaveModel,
} from "@hype/db";

import { setRunValid } from "../../admin/mission-runs";

interface WrongedRun {
	/** Its game. */
	id: string;
	reason: string;
}

const WRONGED: readonly WrongedRun[] = [
	{
		id: "6b2d5098c97087210ae88d57",
		reason:
			"Staff commands made it invalid, not the team. Counts again by decision of the owner (#1982).",
	},
	{
		id: "6b2d6598b8c3f659d7f6ecbb",
		reason:
			"A staff command of ours made it invalid, not the team. Counts again by decision of the staff lead (#1982).",
	},
];

/** A run nobody finished is over when it had no wave for this long. */
const QUIET_MS = 3_600_000;

/** Whether the run has marks left, and is over: until then more waves come. */
async function isWaiting(
	sessionId: mongoose.Types.ObjectId,
	now: Date
): Promise<boolean> {
	const marked = { invalid: { $type: "string" }, sessionId } as const;
	if (await NovusMissionCompletionModel.exists(marked)) {
		return true;
	}
	if (!(await NovusWaveModel.exists(marked))) {
		return false;
	}
	const [finished, going] = await Promise.all([
		NovusMissionCompletionModel.exists({ sessionId }),
		NovusWaveModel.exists({
			playedAt: { $gt: new Date(now.getTime() - QUIET_MS) },
			sessionId,
		}),
	]);
	return finished !== null || going === null;
}

/**
 * Makes these runs count again once they are over. Run by the hourly job
 * `mvm-star-times`; it finds nothing once they do.
 */
export async function restoreRuns(
	now = new Date(),
	runs: readonly WrongedRun[] = WRONGED
): Promise<{ restored: number }> {
	let restored = 0;
	for (const { id, reason } of runs) {
		// biome-ignore lint/performance/noAwaitInLoops: a few runs, off the request path
		if (await isWaiting(new mongoose.Types.ObjectId(id), now)) {
			await setRunValid({ id: null, name: "Engineer 18" }, id, {
				reason,
				valid: true,
			});
			restored += 1;
		}
	}
	return { restored };
}

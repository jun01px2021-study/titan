// Track (pin) a contract run: jobs, side and class contracts (#979). A
// contract is tracked on the side panel with the rest of the player's
// tracked list (#748, ./player-tracking): the hub's pin route lands here.
// Only a run of the player that is still open (running, or finished and
// waiting to be claimed) can be tracked.
import type { EventCtx } from "../core/registry";
import { setTracked } from "./player-tracking";

/** Run statuses the hub shows as open: running (or late) and ready to claim. */
export const PINNABLE_RUN_STATUSES = ["active", "complete"] as const;

export async function pinContract(
	ctx: EventCtx,
	payload: { pinned: boolean; runId: string }
) {
	const done = await setTracked(
		ctx,
		{ id: payload.runId, kind: "contract" },
		payload.pinned
	);
	return { pinned: done.tracked, runId: payload.runId };
}

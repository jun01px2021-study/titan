// Time played on the contracts a player is on, so the contracts hub can estimate from
// play time instead of the wall clock: every playtime flush of the game
// (players-chat `onPlaytime`, inside the `counters.delta` transaction) adds
// the player's seconds (AFK included, #799) to every active run (#1858). Display only: nothing is
// paid from it.
import { ContractRunModel } from "@hype/db";

import type { EventCtx } from "../core/registry";

/** Add `seconds` to the player's active runs (runs from before tracking stay unset). */
export async function addContractPlaytime(
	ctx: EventCtx,
	seconds: number
): Promise<void> {
	const add = Math.max(0, Math.floor(seconds));
	if (add <= 0 || !ctx.userId) {
		return;
	}
	await ContractRunModel.updateMany(
		{
			playedSeconds: { $exists: true },
			status: "active",
			userId: ctx.userId,
		},
		{ $inc: { playedSeconds: add } },
		{ session: ctx.session }
	);
}

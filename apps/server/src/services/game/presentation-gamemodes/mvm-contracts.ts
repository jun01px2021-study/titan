// A contract whose tasks are goals of a Machine Attacks episode or a 30 Waves
// mission (`data.stepKey`): only the server's own report of a goal counts them.
// The Market has no new ones (#1627, services/challenges/
// campaigns-leave-market.ts), but one a player holds can still be finished.
// Unlike the campaign's step, which pays once per player, a contract counts
// the goal again each time the player takes it.
import { ContractTaskModel } from "@hype/db";

import { activeRuns } from "../challenges-contracts/contract-info";
import { type EventCtx, getCounterPrefixHandler } from "../core/registry";
import type { Player } from "./common";

/** Counts the goal `stepKey` on every contract the player is on that asks for it. */
export async function countContractStep(
	ctx: EventCtx,
	player: Player,
	stepKey: string
): Promise<void> {
	const count = getCounterPrefixHandler("contract");
	const runs = count ? await activeRuns(player.userId, ctx.session) : [];
	if (!count || runs.length === 0) {
		return;
	}
	const tasks = await ContractTaskModel.find(
		{ "data.stepKey": stepKey, runId: { $in: runs.map((r) => r._id) } },
		{ goal: 1, progress: 1, runId: 1 },
		{ session: ctx.session }
	).lean();
	const entries = tasks
		.filter((t) => (t.progress ?? 0) < (t.goal ?? 0))
		.map((t) => {
			const parts = [String(t.runId), String(t._id)];
			return { delta: 1, key: `contract:${parts.join(":")}`, parts };
		});
	if (entries.length === 0) {
		return;
	}
	// The event is the server's, for everyone on the team: the contract is this
	// player's. One goal is one moment, so the window has no length.
	await count(
		{ ...ctx, steamId: player.steamId, userId: player.userId },
		entries,
		{ from: ctx.occurredAt, to: ctx.occurredAt }
	);
}

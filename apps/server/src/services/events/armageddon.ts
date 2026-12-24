// Armageddon (#392): while an event with that effect runs on a Titan server,
// every player on it gets one Nuke, once per event.
//
// It hangs on the playtime each server sends for its players every few
// seconds, so a player who joins halfway gets one too, and a missed or late
// report only makes it later. Never twice: the row of the event and the player
// (`game_event_nukes`, unique) is written in the transaction that gives the
// item. A report that is sent again, or two servers at once, finds it there.
import { GameEventNukeModel, mongoose, StoreItemModel } from "@hype/db";

import { logGameError } from "../game/core/log";
import type { EventCtx } from "../game/core/registry";
import { collectableClauses } from "../inventory/collectables";
import { currentEffects, runningEffects } from "./event-effects-schedule";

export const ARMAGEDDON_REASON = "event:armageddon";

/** The Nuke of the shop: not a collectable copy of it, and not the Dud Nuke. */
const nukeFilter = (): Record<string, unknown> => ({
	$nor: collectableClauses(),
	function: "Item_Nuke",
	parentId: null,
	retiredAt: null,
	type: "Consumable",
});

/** Events whose missing Nuke is in the log already. */
const told = new Set<string>();

/** Gives the player of one playtime report the Nuke of each running event. */
export async function giveArmageddonNukes(ctx: EventCtx): Promise<void> {
	const { server, session, steamId, userId } = ctx;
	// No items on the word of a community server, even when its event says so.
	if (!(steamId && userId && server.trust === "official")) {
		return;
	}
	const running = runningEffects(
		await currentEffects(ctx.receivedAt),
		"armageddon",
		server,
		ctx.occurredAt
	);
	for (const effect of running) {
		const eventId = new mongoose.Types.ObjectId(effect.eventId);
		// biome-ignore lint/performance/noAwaitInLoops: one transaction, one step at a time
		const had = await GameEventNukeModel.exists({ eventId, steamId }).session(
			session
		);
		if (had) {
			continue;
		}
		const nuke = await StoreItemModel.findOne(
			nukeFilter(),
			{ _id: 1 },
			{ session }
		)
			.sort({ _id: 1 })
			.lean();
		if (!nuke) {
			// Not a reason to refuse the player's playtime.
			if (!told.has(effect.eventId)) {
				told.add(effect.eventId);
				logGameError("[events] armageddon: the shop has no Nuke to give");
			}
			return;
		}
		await GameEventNukeModel.create([{ eventId, steamId, userId }], {
			session,
		});
		await ctx.rewards.grant(
			userId,
			[{ itemRef: String(nuke._id), kind: "item", qty: 1 }],
			{ reason: ARMAGEDDON_REASON }
		);
	}
}

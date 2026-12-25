// MvM-only consumables of `store.consume`: the MvM Cash Pack (#1074) and the
// MvM Tour Ticket (#295). Both are refused off MvM (NOT_MVM, not spent). The
// plugin arms a Tour Ticket locally and sends its `store.consume` only on
// `mvm_mission_complete`, so that consume is the bonus grant: one chest of
// TOUR_TICKET_BONUS's tier for the owner. A lost mission, a map change or a
// player who left sends nothing and spends nothing.
import { isMvmOnlyItem } from "@hype/contracts/item-modes";
import { ServerLiveModel } from "@hype/db";
import { type GrantedItem, TOUR_TICKET_BONUS } from "@hype/game-contract";

import type { MadeFrom } from "../../market/item-hold";
import type { EventCtx } from "../core/registry";
import type { ObjectId } from "../core/types";
import { isMvmServer } from "../economy/boosts";
import { grantChest } from "./grants";

export const MVM_TOUR_TICKET_FUNCTION = "Item_MvMTourTicket";
export const NOT_MVM_MESSAGE = "MvM only. The item was not consumed.";

/**
 * Refuses an MvM-only item (NOT_MVM) unless the calling server is on an `mvm_`
 * map (its last live state) or tagged `mvm`. Runs before the unit is spent.
 */
export async function requireMvmServer(
	ctx: EventCtx,
	fn: string
): Promise<void> {
	if (!isMvmOnlyItem({ function: fn })) {
		return;
	}
	const live = await ServerLiveModel.findOne(
		{ serverId: ctx.server._id },
		{ map: 1 },
		{ session: ctx.session }
	).lean<{ map?: string }>();
	if (!isMvmServer(live?.map ?? "", ctx.server.tags)) {
		ctx.reject("NOT_MVM", NOT_MVM_MESSAGE);
	}
}

/** The Tour Ticket's mission-complete bonus, granted to its owner. `from`: the ticket's hold and shop rule. */
export async function grantTourTicketBonus(
	ctx: EventCtx,
	owner: { steamId: string; userId: ObjectId },
	from: MadeFrom = {}
): Promise<GrantedItem[]> {
	return [await grantChest(ctx, owner, TOUR_TICKET_BONUS.tier, from)];
}

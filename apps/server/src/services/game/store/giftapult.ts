// Giftapult (#276, #1351): a consumable that fires a gift at another player
// on the same server, like TF2's Giftapult. The API does all of it; the
// plugin only gates the slot, shows the launch and announces it in chat.
//
// - Recipient: one random player with an open session on the calling server
//   who has a titan.tf account (GamePresence with a userId), never the user.
//   Bots never have an account, so they never get one.
// - Gift: one chest rolled on STACK_OF_CHESTS_TABLE, the same roll each
//   player gets from a Stack of Chests, granted through the reward kernel
//   with reason Item_Giftapult and `found` = a gift from the user, so the copy
//   carries the giver's gift origin (item-cause GIFT_VIA_BY_REASON).
// - Nobody to receive it (NO_GIFT_RECIPIENT) or no chest in the catalog
//   (REWARD_MISSING): refused before the unit is spent, so nothing to refund.
import { GamePresenceModel } from "@hype/db";
import { pick, randomInt } from "@hype/db/lib/fair";
import {
	GIFTAPULT_FUNCTION,
	type GrantedItem,
	STACK_OF_CHESTS_TABLE,
} from "@hype/game-contract";

import type { MadeFrom } from "../../market/item-hold";
import type { EventCtx } from "../core/registry";
import { grantRewards } from "../core/rewards";
import type { ObjectId } from "../core/types";
import { rollTable } from "./grants";
import { itemsByLegacyId, type StoreItemDoc, toGranted } from "./items";

export const NO_GIFT_RECIPIENT_MESSAGE =
	"Nobody else on this server can receive a gift right now. The item was not consumed.";

/** Who the gift goes to and what it is, settled before the unit is spent. */
export interface GiftapultShot {
	item: StoreItemDoc;
	recipient: { steamId: string; userId: ObjectId };
}

/** Max open sessions read when picking the recipient. */
const RECIPIENT_SCAN = 200;

/**
 * Picks the recipient and rolls the gift. Rejects NO_GIFT_RECIPIENT or
 * REWARD_MISSING; called before the unit is removed.
 */
export async function aimGiftapult(
	ctx: EventCtx,
	giver: { steamId: string; userId: ObjectId }
): Promise<GiftapultShot> {
	const docs = await GamePresenceModel.find(
		{
			endedAt: null,
			serverId: ctx.server._id,
			steamId: { $ne: giver.steamId },
			userId: { $ne: null },
		},
		{ steamId: 1, userId: 1 },
		{ session: ctx.session }
	)
		.limit(RECIPIENT_SCAN)
		.lean<{ steamId: string; userId: ObjectId }[]>();
	// Another Steam account linked to the same titan.tf user is still the user.
	const present = docs.filter((d) => String(d.userId) !== String(giver.userId));
	if (present.length === 0) {
		ctx.reject("NO_GIFT_RECIPIENT", NO_GIFT_RECIPIENT_MESSAGE);
	}
	const { legacyId } = rollTable(STACK_OF_CHESTS_TABLE, randomInt(0, 101));
	const item = (await itemsByLegacyId(ctx, [legacyId])).get(legacyId);
	if (!item) {
		ctx.reject("REWARD_MISSING", "The gift is not available right now.");
	}
	const to = pick(present);
	return { item, recipient: { steamId: to.steamId, userId: to.userId } };
}

/**
 * Grants the aimed gift to its recipient as the giver's gift and sends them a
 * `store.gift` notice. The one granted item is the consume result's grant.
 * `from`: the hold and shop rule of the used Giftapult.
 */
export async function fireGiftapult(
	ctx: EventCtx,
	giver: { steamId: string; userId: ObjectId },
	giverName: string,
	{ item, recipient }: GiftapultShot,
	from: MadeFrom = {}
): Promise<GrantedItem[]> {
	const summary = await grantRewards(
		ctx,
		recipient.userId,
		[
			{
				found: {
					from: { name: giverName, userId: giver.userId },
					method: "gift",
				},
				itemRef: String(item._id),
				kind: "item",
				qty: 1,
			},
		],
		{ ...from, reason: GIFTAPULT_FUNCTION }
	);
	const inventoryId = summary.items[0]?.inventoryIds[0];
	if (!inventoryId) {
		throw new Error("fireGiftapult: kernel granted nothing");
	}
	const granted = toGranted(item, inventoryId, recipient.steamId);
	ctx.notice(recipient.steamId, "store.gift", {
		from: giverName,
		item: granted,
		source: GIFTAPULT_FUNCTION,
	});
	return [granted];
}

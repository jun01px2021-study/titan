// The chest on day 7 of the posting streak (#152): the post that pays the last
// day's 70 gems also gives an Uncommon chest, in the same transaction, so a
// streak pays both or neither. It reaches the player like any other reward:
// their inventory, the found window and one notification.
import { type mongoose, StoreItemModel } from "@hype/db";

import { CHEST_ITEM_IDS } from "../game/economy/levelup";
import { itemRefs, recordFound } from "../inventory/found";
import { grantItems } from "../inventory/items";

type ObjectId = mongoose.Types.ObjectId;

/** The chest of the streak's last day. */
export const STREAK_CHEST = {
	name: "Uncommon Chest",
	quality: "Uncommon",
} as const;

/**
 * Give the streak chest. False when the catalogue has no such chest: the post
 * and its gems still count.
 */
export async function grantStreakChest(
	owner: { steamId: string; userId: ObjectId },
	now: Date,
	session: mongoose.ClientSession
): Promise<boolean> {
	const chest = await StoreItemModel.findOne(
		{ legacyId: CHEST_ITEM_IDS[STREAK_CHEST.quality] },
		{ _id: 1 },
		{ session }
	).lean<{ _id: ObjectId }>();
	if (!chest) {
		return false;
	}
	const ids = await grantItems(owner, chest._id, 1, session, {
		cause: {
			activity: "daily-streak",
			// Everyone who keeps posting gets it: no news for the feed or chat.
			news: false,
			origin: "reward",
			ref: { id: `post:${now.toISOString()}`, type: "DailyTask" },
		},
	});
	await recordFound(
		{
			method: "reward",
			notice: () => ({
				message:
					"You reached day 7 of your posting streak. Your Uncommon chest is in your inventory.",
				title: "Posting streak: day 7",
				type: "progression.streakChest",
			}),
			recipients: [{ ...owner, refs: itemRefs(ids, chest._id) }],
		},
		session,
		now
	);
	return true;
}

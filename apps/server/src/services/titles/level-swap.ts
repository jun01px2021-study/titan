// A level-up swaps the title of a level for the next one's (Tinkerer to
// Builder, a donor tier, an admin rank): one title is granted, the other taken
// back. To the player it is one title that went up, so what they chose for it
// goes along (#1678): the paint, the styles and the size (#1676) of the old
// copy, and the Title slot it is worn in. The slot only ever moves from the
// title they wore to its next level; a title they did not wear is not put on.
import { TITLE_SLOT_ID } from "@hype/contracts/player-titles";
import { LoadoutSlotModel, type mongoose } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { carryLook } from "../inventory/item-styles";
import { ADMIN_RANK_TITLE_KEYS } from "./admin-rank-titles";
import { CONTRIBUTOR_LEVEL_TITLE_KEYS } from "./contributor-level-titles";
import { DONOR_LEVEL_TITLE_KEYS } from "./donor-level-titles";
import { forgetEquippedTitle } from "./equipped";
import { activeTitleKeys, findTitleDefinition, revokeGrant } from "./grants";

type ObjectId = mongoose.Types.ObjectId;

/** The titles of which a player holds one at a time, the one of their level. */
const LADDERS: readonly (readonly string[])[] = [
	ADMIN_RANK_TITLE_KEYS,
	CONTRIBUTOR_LEVEL_TITLE_KEYS,
	DONOR_LEVEL_TITLE_KEYS,
];

/**
 * Take the title `key` back from `userId`. When they already hold another
 * title of the same ladder, that one takes its place: its copy gets the look
 * and the slot first, in the same transaction. The sync grants before it takes
 * back, so on a level-up the next level's title is there; when that grant
 * failed there is none, and the title is only taken back.
 */
export async function takeTitleBack(
	userId: ObjectId,
	key: string
): Promise<boolean> {
	const ladder = LADDERS.find((keys) => keys.includes(key));
	if (!ladder) {
		return await revokeGrant({ key, userId });
	}
	const done = await withTransaction(async (session) => {
		const held = await activeTitleKeys(userId, session);
		const next = held.find((other) => other !== key && ladder.includes(other));
		if (next) {
			await handOn(userId, { from: key, to: next }, session);
		}
		return await revokeGrant({ key, session, userId });
	});
	forgetEquippedTitle(userId);
	return done;
}

/** Give the title `to` the look of `from`, and its place where it is worn. */
async function handOn(
	userId: ObjectId,
	keys: { from: string; to: string },
	session: mongoose.ClientSession
): Promise<void> {
	const from = await findTitleDefinition(keys.from, session);
	const to = await findTitleDefinition(keys.to, session);
	if (!(from && to)) {
		return;
	}
	const items = { from: from._id, to: to._id };
	if (await carryLook(userId, items, session)) {
		await LoadoutSlotModel.updateMany(
			{ itemId: from._id, slot: TITLE_SLOT_ID, userId },
			// The picked copy was of the old title (#1621).
			{ $set: { itemId: to._id }, $unset: { inventoryId: 1 } },
			{ session }
		);
	}
}

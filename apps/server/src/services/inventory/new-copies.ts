// New items (#226): copies their owner has not looked at since they arrived.
// The item gateway sets `unseen` on a copy that comes to a player (grant,
// trade, sale, prize, gift) and leaves it out when the copy only comes back to
// its own owner. Here it is counted and cleared.
import { InventoryItemModel, type mongoose } from "@hype/db";

import { oid } from "./queries";

type Id = string | mongoose.Types.ObjectId;

/** How many new items the player has (from the partial index, no documents). */
export const newCopyCount = (userId: Id): Promise<number> =>
	InventoryItemModel.countDocuments({ unseen: true, userId }).exec();

/** Clear the marker of these copies, or of all; the number that were new. */
export async function markCopiesSeen(
	userId: Id,
	ids?: readonly Id[]
): Promise<number> {
	const result = await InventoryItemModel.updateMany(
		{ unseen: true, userId, ...(ids ? { _id: { $in: ids.map(oid) } } : {}) },
		{ $unset: { unseen: 1 } },
		{ timestamps: false }
	);
	return result.modifiedCount;
}

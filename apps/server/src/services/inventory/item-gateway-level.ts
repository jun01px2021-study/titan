// The item gateway for the level a copy gains while it is equipped (#300). It
// changes only `level` and `levelXp` of the row, in place (same `_id`, same
// owner, same serial, same hold) and in the caller's transaction. Which copies
// gain, and how much, is decided by ./item-xp.ts.
import type { ItemProgress } from "@hype/contracts/item-xp";
import { InventoryItemModel, type mongoose } from "@hype/db";

type ObjectId = mongoose.Types.ObjectId;

export interface CopyProgress extends ItemProgress {
	/** The level it was read with: another one means it changed since. */
	from: number;
	rowId: ObjectId;
}

/** Store the new level and XP of copies `userId` still holds, in one write. */
export async function setCopyLevels(
	userId: ObjectId,
	copies: readonly CopyProgress[],
	session: mongoose.ClientSession
): Promise<void> {
	await InventoryItemModel.bulkWrite(
		copies.map(({ from, level, rowId, xp }) => ({
			updateOne: {
				filter: { _id: rowId, level: from, userId },
				update: { $set: { level, levelXp: xp } },
			},
		})),
		{ session }
	);
}

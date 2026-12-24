// Keeps the stored search name of every item right (#1744). The model's hook
// writes `searchName` when an item is saved, so a row keeps the name an older
// rule made (it left a colour code in place when the letter behind it is a hex
// digit: "#5773f1Bl#6a74eea#7374ecck Knight") until somebody saves it again,
// and an update query that forgets it leaves it behind.
import { itemSearchName, StoreItemModel } from "@hype/db";

import { invalidateItemCaches } from "./staff-items/audit";

/**
 * Gives every item whose `searchName` is not `itemSearchName` of its rarity,
 * name and function the right one. Returns how many changed; a re-run finds
 * nothing. `updatedAt` moves with it, so the game servers read these items
 * again and get their names without codes (services/game/store/catalog.ts).
 */
export async function fixItemSearchNames(): Promise<number> {
	const rows = await StoreItemModel.find(
		{},
		{ function: 1, name: 1, quality: 1, searchName: 1 }
	).lean();
	const stale = rows.flatMap((row) => {
		const { _id, name, quality, searchName } = row;
		const right = itemSearchName(quality ?? "", name ?? "", row.function);
		return right === searchName ? [] : [{ _id, name, quality, right }];
	});
	if (stale.length === 0) {
		return 0;
	}
	const { modifiedCount } = await StoreItemModel.bulkWrite(
		stale.map(({ _id, name, quality, right }) => ({
			updateOne: {
				// The name it was read with: a staff edit in between wins.
				filter: { _id, name: name ?? null, quality: quality ?? null },
				update: { $set: { searchName: right } },
			},
		})),
		{ ordered: false }
	);
	if (modifiedCount > 0) {
		invalidateItemCaches();
	}
	return modifiedCount;
}

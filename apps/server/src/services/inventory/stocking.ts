// Gift Stuffed Stocking (#1766): the old site listed it with goodies inside and
// one use, but nothing could open it. It opens like a chest now, for one random
// item of the two Nice winter chests (SEASONAL_CHESTS). The function is on the
// definition, so every copy a player already owns opens too. The Titanium
// stocking is a definition of its own and stays a collectable.
import { StoreItemModel } from "@hype/db";

import { SEASONAL_CHESTS } from "./catalog";
import { invalidateStoreCatalog } from "./catalog-cache";

export const STOCKING_LEGACY_ID = 2299;
export const STOCKING_FUNCTION = "Chest_WinterStocking";

/** The functions a chest opens with (`chestDropFilter`). */
const OPENS = ["Chest", ...Object.keys(SEASONAL_CHESTS)];

/**
 * Gives the Common stocking its chest function while the one it has opens
 * nothing, so another chest staff choose for it stays. Returns how many items
 * changed.
 */
export async function openableStocking(): Promise<number> {
	const { modifiedCount } = await StoreItemModel.updateOne(
		{
			function: { $nin: OPENS },
			legacyId: STOCKING_LEGACY_ID,
			quality: "Common",
		},
		{ $set: { function: STOCKING_FUNCTION } }
	);
	if (modifiedCount > 0) {
		invalidateStoreCatalog();
	}
	return modifiedCount;
}

/**
 * Items whose text said they can be used while nothing uses them (#1766): the
 * collectable stocking, the Bank Note and both Strangifiers. The text says so
 * now. `from` is the exact old text, so a staff edit stays.
 */
export const UNUSABLE_TEXTS: readonly {
	from: string;
	legacyIds: readonly number[];
	to: string;
}[] = [
	{
		from: "Contains an assortment of goodies for\ngood little Mercenaries.\n\nThis is a limited use item. Uses: 1",
		legacyIds: [3683],
		to: "Contains an assortment of goodies for\ngood little Mercenaries.\n\nA collectable: it can't be opened.",
	},
	{
		from: "This item can be redeemed by using.",
		legacyIds: [2305],
		to: "A collectable: it can't be redeemed.",
	},
	{
		from: "Used to add strange qualities\nto specific items.",
		legacyIds: [2297, 3682],
		to: "Made to add strange qualities\nto specific items.\n\nA collectable: it can't be used.",
	},
];

/** Sets the texts of UNUSABLE_TEXTS. Returns how many items changed. */
export async function fixUnusableTexts(): Promise<number> {
	const changed = await Promise.all(
		UNUSABLE_TEXTS.map(({ from, legacyIds, to }) =>
			StoreItemModel.updateMany(
				{ description: from, legacyId: { $in: legacyIds } },
				{ $set: { description: to } }
			)
		)
	);
	const total = changed.reduce(
		(sum, { modifiedCount }) => sum + modifiedCount,
		0
	);
	if (total > 0) {
		invalidateStoreCatalog();
	}
	return total;
}

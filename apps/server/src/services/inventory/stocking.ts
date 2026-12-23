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

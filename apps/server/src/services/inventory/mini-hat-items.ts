// Mini Hat shop items (#1998), one for each row of @hype/contracts/mini-hats.
// pets_tf2 shows them on the pet and buildinghats on the buildings. The ensure
// job writes the items to the catalog; existing rows (and staff edits) stay.
import {
	MINI_HAT_ITEM_TYPE,
	MINI_HATS,
	type MiniHatQuality,
} from "@hype/contracts/mini-hats";

import { type CatalogItemDef, ensureReleasedItems } from "./released-items";

/** Legacy ids 14600 on, clear of the pet titles (14300 on). */
export const MINI_HAT_FIRST_ID = 14_600;

/** Integer cents by quality, the same as the backblings. */
const PRICE = {
	Common: 999,
	Epic: 14_999,
	Legendary: 49_999,
	Rare: 9999,
	Uncommon: 4999,
} as const satisfies Record<MiniHatQuality, number>;

export const MINI_HAT_ITEMS: readonly CatalogItemDef[] = MINI_HATS.map(
	({ name, quality, slug }, row): CatalogItemDef => ({
		description:
			"A hat for your pet or your buildings. Up to 3 stand on your pet, and up to 3 on each of your buildings.",
		function: slug,
		image: `art/mini-hats/${slug}.webp`,
		legacyId: MINI_HAT_FIRST_ID + row,
		name: `${MINI_HAT_ITEM_TYPE}: ${name}`,
		price: PRICE[quality],
		quality,
		type: MINI_HAT_ITEM_TYPE,
	})
);

/** Adds the mini hats the catalog is missing. */
export const ensureMiniHatItems = (
	items: readonly CatalogItemDef[] = MINI_HAT_ITEMS
): Promise<number> => ensureReleasedItems(items);

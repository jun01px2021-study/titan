// Backbling shop items (#332), one for each row of @hype/contracts/backblings.
// titan-effects shows them on the back. The ensure job writes the items to the
// catalog; existing rows (and staff edits) stay.
import {
	BACKBLING_ITEM_TYPE,
	BACKBLINGS,
	type BackblingQuality,
} from "@hype/contracts/backblings";

import { type CatalogItemDef, ensureReleasedItems } from "./released-items";

/** Legacy ids 5200 on, clear of the spray sounds (5150 on). */
export const BACKBLING_FIRST_ID = 5200;

/** Integer cents by quality, the same as the entrance themes. */
const PRICE = {
	Common: 999,
	Epic: 14_999,
	Legendary: 49_999,
	Rare: 9999,
	Uncommon: 4999,
} as const satisfies Record<BackblingQuality, number>;

export const BACKBLING_ITEMS: readonly CatalogItemDef[] = BACKBLINGS.map(
	({ name, quality, slug }, row): CatalogItemDef => ({
		description:
			"Worn on your back on every class. It hides while you are cloaked or disguised.",
		function: slug,
		// TF2's store package, until each one has its own picture.
		image: "art/tf2/store-package.webp",
		legacyId: BACKBLING_FIRST_ID + row,
		name: `${BACKBLING_ITEM_TYPE}: ${name}`,
		price: PRICE[quality],
		quality,
		type: BACKBLING_ITEM_TYPE,
	})
);

/** Adds the backblings the catalog is missing. */
export const ensureBackblingItems = (
	items: readonly CatalogItemDef[] = BACKBLING_ITEMS
): Promise<number> => ensureReleasedItems(items);

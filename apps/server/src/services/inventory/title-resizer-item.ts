// The Title Resizer shop item (#1676): used from the inventory on the website
// (./title-size.ts), so like the Gift Wrap it waits for no game contract
// function: the ensure-released-items job adds it with the API deploy that can
// resize a title.
import {
	TITLE_RESIZER_FUNCTION,
	TITLE_RESIZER_TYPE,
	TITLE_SIZE_MAX,
	TITLE_SIZE_MIN,
} from "@hype/contracts/title-size";

import { type CatalogItemDef, ensureReleasedItems } from "./released-items";

/** Legacy id, between the red packet (4031) and the Bounty Head (4035). */
export const TITLE_RESIZER_ID = 4032;

/**
 * Priced between a plain Paint Can (2,999 to 3,999) and a gradient one
 * (9,999): it changes one title for good, but only its size.
 */
export const TITLE_RESIZER: CatalogItemDef = {
	description: `Use it on a title you own to change how large it is above your head, from ${TITLE_SIZE_MIN}% to ${TITLE_SIZE_MAX}% of the normal size. You see the title above your character before you confirm. Resizing again replaces the size; you can set the title back to its normal size at any time. The Title Resizer is used up.`,
	function: TITLE_RESIZER_FUNCTION,
	image: "art/items/title-resizer.webp",
	legacyId: TITLE_RESIZER_ID,
	name: "Title Resizer",
	price: 4999,
	quality: "Rare",
	type: TITLE_RESIZER_TYPE,
};

/** Adds the Title Resizer to the catalog when it is missing (1 when added). */
export const ensureTitleResizerItem = (): Promise<number> =>
	ensureReleasedItems([TITLE_RESIZER]);

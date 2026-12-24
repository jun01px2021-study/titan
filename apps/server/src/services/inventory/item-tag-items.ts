// The Naming Tag and Description Tag shop items (#1358): used from the
// inventory on the website (./item-tags.ts), so like the Title Resizer they
// wait for no game contract function: the ensure-released-items job adds them
// with the API deploy that can use them.
import { ITEM_TAGS } from "@hype/contracts/item-tags";

import { type CatalogItemDef, ensureReleasedItems } from "./released-items";

const { description, name } = ITEM_TAGS;

/** Legacy ids, between the Title Resizer (4032) and the Bounty Head (4035). */
export const NAMING_TAG_ID = 4033;
export const DESCRIPTION_TAG_ID = 4034;

/**
 * Priced like a plain Paint Can and a little under it: they change one copy
 * for good, but only its words.
 */
export const ITEM_TAG_ITEMS: readonly CatalogItemDef[] = [
	{
		description: `Use it on an item you own to give it a name of your own, up to ${name.maxLength} characters. Everyone sees the name in quotes, with the item's real name next to it. Naming it again replaces the name; you can remove it at any time. The Naming Tag is used up.`,
		function: name.function,
		image: "art/items/naming-tag.svg",
		legacyId: NAMING_TAG_ID,
		name: name.type,
		price: 2999,
		quality: "Uncommon",
		type: name.type,
	},
	{
		description: `Use it on an item you own to write a line on it, up to ${description.maxLength} characters. Everyone who looks at the item sees it in quotes. Writing again replaces the line; you can remove it at any time. The Description Tag is used up.`,
		function: description.function,
		image: "art/items/description-tag.svg",
		legacyId: DESCRIPTION_TAG_ID,
		name: description.type,
		price: 1999,
		quality: "Uncommon",
		type: description.type,
	},
];

/** Adds both tags to the catalog when they are missing (how many were added). */
export const ensureItemTagItems = (): Promise<number> =>
	ensureReleasedItems([...ITEM_TAG_ITEMS]);

// Custom taunt shop items (#1696): a dance the player does in the game with its
// command or from !taunt (@hype/contracts/taunts). titan-cosmetics plays them,
// and asks for the item from the moment the shop sells it. The ensure job
// writes the items to the catalog; existing rows (and staff edits) stay.
import { TAUNT_ITEM_TYPE } from "@hype/contracts/taunt-type";
import {
	type CustomTaunt,
	TAUNT_NAME_PREFIX,
	TAUNTS,
	type TauntQuality,
	tauntClassName,
} from "@hype/contracts/taunts";

import { type CatalogItemDef, ensureReleasedItems } from "./released-items";

/** Legacy ids 4240 on, between the say sounds (4200) and the site looks (4300). */
export const TAUNT_FIRST_ID = 4240;

/** Integer cents by quality. */
const PRICE = {
	Epic: 14_999,
	Legendary: 49_999,
	Rare: 9999,
} as const satisfies Record<TauntQuality, number>;

/** What it does, how to use it, and the credit its licence asks for. */
const describeTaunt = (taunt: CustomTaunt): string =>
	`Dance ${taunt.dance}. Play ${taunt.classes.map(tauntClassName).join(" or ")} and type !${taunt.slug} in the game chat, or pick it in !taunt. Press your taunt key to stop. Animation by ${taunt.author} (${taunt.licence}), fitted to the game by Titan.`;

const itemOf = (taunt: CustomTaunt, row: number): CatalogItemDef => ({
	description: describeTaunt(taunt),
	function: taunt.slug,
	image: taunt.image,
	legacyId: TAUNT_FIRST_ID + row,
	name: `${TAUNT_NAME_PREFIX}${taunt.name}`,
	price: PRICE[taunt.quality],
	quality: taunt.quality,
	type: TAUNT_ITEM_TYPE,
});

/** The taunts on sale: one that waits for the servers keeps its id. */
export const TAUNT_ITEMS: readonly CatalogItemDef[] = TAUNTS.flatMap(
	(taunt, row) => (taunt.waiting ? [] : [itemOf(taunt, row)])
);

/** Adds the custom taunts the catalog is missing. */
export const ensureTauntItems = (
	items: readonly CatalogItemDef[] = TAUNT_ITEMS
): Promise<number> => ensureReleasedItems(items);

// Player Titles sold in the shop (#932): worn in the Title loadout slot, shown
// next to the owner's name on the site and in game (services/titles). They
// have no `titleKey`, so the title grants never hand them out or take them
// back. The words are the item name after "Title: ", the function its colour.
// The ensure job writes them to the catalog; existing rows (and staff edits)
// stay.
import {
	TITLE_ITEM_IMAGE,
	TITLE_ITEM_TYPE,
	TITLE_NAME_PREFIX,
} from "@hype/contracts/player-titles";
import { titleItemDescription } from "@hype/contracts/title-item-info";

import { type CatalogItemDef, ensureReleasedItems } from "./released-items";

/** Legacy ids 4080 on, clear of the building titles (4070-4079). */
export const SHOP_TITLE_FIRST_ID = 4080;

/** Never Common: services/titles/item-info.ts re-grades a Common title by its holders. */
const PRICE = {
	Epic: 14_999,
	Legendary: 49_999,
	Rare: 9999,
	Uncommon: 4999,
} as const satisfies Partial<Record<CatalogItemDef["quality"], number>>;

/** [quality, colour, words]. Add new rows at the end: the row number is the legacy id. */
const TITLES: readonly [
	quality: keyof typeof PRICE,
	colour: string,
	words: string,
][] = [
	["Uncommon", "64E765", "Sandwich Enjoyer"],
	["Uncommon", "4BDEFF", "Dispenser Camper"],
	["Uncommon", "FF7F50", "Cart Whisperer"],
	["Uncommon", "E0DA66", "Part-Time Mercenary"],
	["Rare", "FF4040", "Crit Collector"],
	["Rare", "FFA600", "Rocket Scientist"],
	["Rare", "40E0D0", "Chaos Engineer"],
	["Epic", "EF4293", "Hat Connoisseur"],
	["Epic", "D32CE6", "Walking Plot Twist"],
	["Legendary", "FFD700", "Main Character"],
];

export const SHOP_TITLE_ITEMS: readonly CatalogItemDef[] = TITLES.map(
	([quality, colour, words], row) => ({
		description: titleItemDescription(null, { forSale: true }),
		function: colour,
		image: TITLE_ITEM_IMAGE,
		legacyId: SHOP_TITLE_FIRST_ID + row,
		name: `${TITLE_NAME_PREFIX}${words}`,
		price: PRICE[quality],
		quality,
		type: TITLE_ITEM_TYPE,
	})
);

/** Adds the shop titles the catalog is missing. */
export const ensureShopTitleItems = (): Promise<number> =>
	ensureReleasedItems(SHOP_TITLE_ITEMS);

// Building Title shop items (#1346): titles shown above the owner's Engineer
// buildings by titan-hud (building-titles.sp), sold in the shop and worn in
// the Building Title loadout slot (@hype/contracts/building-titles). The
// function is the title's colour, 6 hex digits like a title's. The ensure
// job writes them to the catalog; existing rows (and staff edits) stay.
import {
	BUILDING_TITLE_ITEM_TYPE,
	BUILDING_TITLE_NAME_PREFIX,
} from "@hype/contracts/building-titles";
import { TITLE_ITEM_IMAGE } from "@hype/contracts/player-titles";

import { type CatalogItemDef, ensureReleasedItems } from "./released-items";

/** Legacy ids 4070 on, clear of the sound and music items (4040-4066). */
export const BUILDING_TITLE_FIRST_ID = 4070;

const buildingTitle = (
	offset: number,
	words: string,
	colour: string,
	price: number,
	quality: CatalogItemDef["quality"]
): CatalogItemDef => ({
	description: `Shows "${words}" above your Sentry Gun, Dispenser and Teleporters in game. Equip it in your loadout's Building Title slot.`,
	function: colour,
	image: TITLE_ITEM_IMAGE,
	legacyId: BUILDING_TITLE_FIRST_ID + offset,
	name: `${BUILDING_TITLE_NAME_PREFIX}${words}`,
	price,
	quality,
	type: BUILDING_TITLE_ITEM_TYPE,
});

export const BUILDING_TITLE_ITEMS: readonly CatalogItemDef[] = [
	buildingTitle(0, "Do Not Touch", "FF4040", 2999, "Common"),
	buildingTitle(1, "Sentry Nest", "4BDEFF", 4999, "Uncommon"),
	buildingTitle(2, "Property of Texas", "E7B53B", 4999, "Uncommon"),
	buildingTitle(3, "Gunslinger Works", "CF6A32", 9999, "Rare"),
	buildingTitle(4, "Titan Engineering", "8650AC", 14_999, "Epic"),
	buildingTitle(5, "Still Under Warranty", "FFA600", 2999, "Common"),
	buildingTitle(6, "Spies Will Be Billed", "FF8FB1", 4999, "Uncommon"),
	buildingTitle(7, "Free Hugs Inside", "64E765", 9999, "Rare"),
	buildingTitle(8, "Grandma Built This", "EF4293", 9999, "Rare"),
	buildingTitle(9, "Eighth Wonder", "FFD700", 49_999, "Legendary"),
];

/** Adds the building title items the catalog is missing. */
export const ensureBuildingTitleItems = (
	items: readonly CatalogItemDef[] = BUILDING_TITLE_ITEMS
): Promise<number> => ensureReleasedItems(items);

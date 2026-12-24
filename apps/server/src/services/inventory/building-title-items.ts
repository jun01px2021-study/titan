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
/** Row 10 on (#1837): 4080 on are the shop titles. */
export const BUILDING_TITLE_NEXT_ID = 14_000;
const FIRST_ROWS = 10;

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
	legacyId:
		offset < FIRST_ROWS
			? BUILDING_TITLE_FIRST_ID + offset
			: BUILDING_TITLE_NEXT_ID + offset - FIRST_ROWS,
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
	buildingTitle(10, "Some Assembly Required", "D9822B", 2999, "Common"),
	buildingTitle(11, "Allergic To Sappers", "5FA832", 2999, "Common"),
	buildingTitle(12, "Bring Metal, Not Advice", "8C96A8", 2999, "Common"),
	buildingTitle(13, "Please Stop Moving Me", "3D9BE0", 4999, "Uncommon"),
	buildingTitle(14, "Hit It Until It Works", "E0602F", 4999, "Uncommon"),
	buildingTitle(15, "Yeehaw Responsibly", "C08A4A", 4999, "Uncommon"),
	buildingTitle(16, "Built While Screaming", "E5484D", 4999, "Uncommon"),
	buildingTitle(17, "Tell The Pyro Thank You", "F2701D", 9999, "Rare"),
	buildingTitle(18, "Eleven PhDs, One Wrench", "2FA89A", 9999, "Rare"),
	buildingTitle(19, "Emotional Support Metal", "B574E0", 9999, "Rare"),
	buildingTitle(20, "Standing Out Of Spite", "8FA31E", 9999, "Rare"),
	buildingTitle(21, "He Said He Would Be Back", "6F86F0", 14_999, "Epic"),
	buildingTitle(22, "Definitely Not A Spy", "E0529C", 14_999, "Epic"),
	buildingTitle(23, "May Contain Bread", "D9A514", 49_999, "Legendary"),
];

/** Adds the building title items the catalog is missing. */
export const ensureBuildingTitleItems = (
	items: readonly CatalogItemDef[] = BUILDING_TITLE_ITEMS
): Promise<number> => ensureReleasedItems(items);

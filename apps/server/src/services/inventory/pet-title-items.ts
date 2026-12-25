// The pet titles of the shop (#1949): titles a player puts on one of their
// pets, shown over it in game by pets_tf2 (title.sp) and on the pet's page
// (@hype/contracts/pets/title-item). The function is the title's colour, 6 hex
// digits like a building title's. The ensure job writes them to the catalog
// once pets are public; existing rows (and staff edits) stay. The titles a pet earns by itself are no
// items (@hype/contracts/pets/earned-titles).
import { PETS_PUBLIC } from "@hype/contracts/pets";
import {
	PET_TITLE_ITEM_TYPE,
	PET_TITLE_NAME_PREFIX,
} from "@hype/contracts/pets/title-item";
import { TITLE_ITEM_IMAGE } from "@hype/contracts/player-titles";

import { type CatalogItemDef, ensureReleasedItems } from "./released-items";

/** Legacy ids 14300 on, clear of the pet egg and the foods (14200-14207). */
export const PET_TITLE_FIRST_ID = 14_300;

/** The same as the building titles cost. */
const PRICES = {
	Common: 2999,
	Epic: 14_999,
	Legendary: 49_999,
	Rare: 9999,
	Uncommon: 4999,
} as const;

/** Words, colour and rarity. Never reuse or reorder a row: its place is its id. */
const ROWS: readonly (readonly [string, string, keyof typeof PRICES])[] = [
	["Pocket Medic", "FF8FB1", "Common"],
	["Need A Dispenser Here", "4BDEFF", "Common"],
	["Bites Spies", "FF4040", "Common"],
	["Fed On Sandviches", "D9822B", "Common"],
	["Will Cap For Treats", "64E765", "Common"],
	["Payload Passenger", "8C96A8", "Common"],
	["Spy Checked Daily", "F2701D", "Uncommon"],
	["Smells Like Jarate", "E7B53B", "Uncommon"],
	["Heavy's New Best Friend", "CF6A32", "Uncommon"],
	["Property Of Mann Co.", "C08A4A", "Uncommon"],
	["Still Waiting At Spawn", "3D9BE0", "Uncommon"],
	["Professional With Standards", "2FA89A", "Rare"],
	["Archimedes' Rival", "F0F0F0", "Rare"],
	["Ate The Intelligence", "6F86F0", "Rare"],
	["Escaped From Pyroland", "EF4293", "Epic"],
	["Balloonicorn's Cousin", "B574E0", "Epic"],
	["Merasmus Wants It Back", "8FA31E", "Epic"],
	["Saxton Hale Approved", "FFA600", "Legendary"],
	["Worth Its Weight In Keys", "FFD700", "Legendary"],
];

export const PET_TITLE_ITEMS: readonly CatalogItemDef[] = ROWS.map(
	([words, colour, quality], row) => ({
		description: `Shows "${words}" over your pet in game. Put it on one of your pets on the pet's page or with !pets title in game.`,
		function: colour,
		image: TITLE_ITEM_IMAGE,
		legacyId: PET_TITLE_FIRST_ID + row,
		name: `${PET_TITLE_NAME_PREFIX}${words}`,
		price: PRICES[quality],
		quality,
		type: PET_TITLE_ITEM_TYPE,
	})
);

/** Adds the pet titles the catalog is missing; none while pets are not public. */
export const ensurePetTitleItems = async (
	open: boolean = PETS_PUBLIC
): Promise<number> => (open ? await ensureReleasedItems(PET_TITLE_ITEMS) : 0);

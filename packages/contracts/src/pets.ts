// Pets as items (#1608): the item types, the Pet slot and what one pet copy
// stores. What a pet is made of is in ./pets/genes, what it eats in
// ./pets/care, its levels and perks in ./pets/perks, its name in ./pets/names
// and the species in ./pets/species. The website, the game API and pets_tf2
// all follow these numbers.
//
// Pure data and functions, no zod: web, native and the server import this file.
import type { PetGender } from "./pets/gender";
import type { PetGenes } from "./pets/genes";

/** Item type of a pet: one catalogue item per species and rarity. */
export const PET_ITEM_TYPE = "Pet";

/** Item type of what a pet eats (PET_FOODS, ./pets/care). */
export const PET_FOOD_ITEM_TYPE = "Pet Food";

/** Item type of what a pet hatches from. */
export const PET_EGG_ITEM_TYPE = "Pet Egg";

/** The three types: none of them ever comes out of a random drop or a chest. */
export const PET_ITEM_TYPES = [
	PET_ITEM_TYPE,
	PET_EGG_ITEM_TYPE,
	PET_FOOD_ITEM_TYPE,
] as const;

/** Is this item type a pet itself? Exact: food and eggs are not pets. */
export const isPetType = (type: string | null | undefined): boolean =>
	(type ?? "").trim() === PET_ITEM_TYPE;

/** The Pet loadout slot. */
export const PET_SLOT_ID = 84;

/** The slot's key in the game's loadout (game-contract LOADOUT_SLOTS). */
export const PET_SLOT_KEY = "pet";

/** The slot's name, on the site and in game. */
export const PET_SLOT_LABEL = "Pet";

/**
 * True when players can get pets. False hides the Pet slot, the pet pages, the
 * docs page and the egg and food categories from everybody but staff. It does
 * not take the egg and the foods off sale: retire them in the item manager.
 */
export const PETS_PUBLIC: boolean = true;

/** Whether this person sees pets: staff do before players, to test them. */
export const petsShownTo = (staff: boolean): boolean => PETS_PUBLIC || staff;

/** What an inventory copy of type Pet stores (`InventoryItem.pet`). */
export interface PetCopy {
	born: Date;
	/** Titles it earned that nothing else on it tells (./pets/earned-titles). */
	earned?: string[] | null;
	/** How full it is, 0 to 100 (./pets/care). */
	food: number;
	/** Absent for the pets from before genders: read it with `petGender`. */
	gender?: PetGender | null;
	/** 1 for a pet from an egg nobody bred, one more than its older parent else. */
	generation: number;
	genes: PetGenes;
	/** When it is no longer a baby (./pets/age); absent for one that never was. */
	grownAt?: Date | null;
	/** Litters it had (./pets/breeding); absent for none. */
	litters?: number | null;
	/** Its own name (./pets/names); "" when it has none. */
	name: string;
	/** Item serials of its two parents; empty for a pet nobody bred. */
	parents: number[];
	/** When it can breed again (./pets/rest); absent for one that need not rest. */
	restsUntil?: Date | null;
	/** Its number in pets.cfg (./pets/species); never changes. */
	species: number;
	/** Key of the earned title it wears (./pets/earned-titles); absent for none. */
	title?: string | null;
	/** What it learnt; its level follows from it (./pets/perks). */
	xp: number;
}

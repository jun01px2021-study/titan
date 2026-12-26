// What each pet egg can give (#2001): its species, all with the same chance,
// and the chance of each pet rarity. The hatch rolls on these numbers and the
// published odds are made from them, so the two can't differ.
import { PET_EGG_KEYS, type PetEggKey, petEggOf } from "./eggs";
import { PET_RARITY_ODDS, type PetRarityOdds } from "./genes";
import { EGG_SPECIES, type PetSpecies } from "./species";

export interface PetEggPool {
	/** Out of 1000. */
	odds: PetRarityOdds;
	species: readonly PetSpecies[];
}

/**
 * Where a species starts: the numbers of pets.cfg by the plainest egg that has
 * them. An egg gives its own species and those of the egg one below it, so a
 * better egg has species that a plainer one never gives. Every species is in
 * exactly one list (egg-pools.test.ts): a new one goes in where it fits.
 */
export const EGG_SPECIES_IDS: Readonly<Record<PetEggKey, readonly number[]>> = {
	// Animals of the farm and the yard, and things that stand around.
	common: [
		1, 2, 3, 5, 6, 7, 16, 18, 19, 20, 21, 38, 66, 67, 68, 73, 77, 80, 81, 86,
		101, 102, 103, 136, 150, 155,
	],
	// Rarer animals, target dummies, cars and small machines.
	epic: [
		14, 15, 23, 27, 36, 37, 39, 40, 43, 44, 71, 76, 104, 105, 106, 107, 108,
		109, 110, 111, 112, 118, 120, 123, 124, 126, 127, 137, 142, 145,
	],
	// Everything as big as a house.
	legendary: [
		30, 31, 41, 91, 93, 94, 95, 96, 113, 114, 115, 116, 117, 125, 134, 146, 147,
		148, 159,
	],
	// The bosses.
	mythic: [55, 89, 90, 92, 135, 153, 156],
	// The nine classes, cases, and people and creatures of City 17.
	rare: [
		9, 10, 11, 12, 13, 22, 24, 25, 26, 28, 29, 34, 35, 42, 46, 47, 48, 49, 50,
		51, 52, 53, 54, 70, 74, 75, 78, 84, 88, 97, 98, 99, 100, 121, 122, 133, 138,
		140, 141, 151, 152, 158, 161,
	],
	uncommon: [
		4, 8, 17, 32, 33, 45, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 69, 72, 79,
		82, 83, 85, 87, 119, 128, 129, 130, 131, 132, 139, 143, 144, 149, 154, 157,
		160,
	],
};

/** Each row adds up to 1000. Even the plainest egg can give a Mythic pet. */
const ODDS: Readonly<Record<PetEggKey, PetRarityOdds>> = {
	common: {
		Common: 700,
		Epic: 19,
		Legendary: 5,
		Mythic: 1,
		Rare: 75,
		Uncommon: 200,
	},
	epic: {
		Common: 80,
		Epic: 230,
		Legendary: 80,
		Mythic: 20,
		Rare: 370,
		Uncommon: 220,
	},
	legendary: {
		Common: 0,
		Epic: 370,
		Legendary: 220,
		Mythic: 60,
		Rare: 270,
		Uncommon: 80,
	},
	mythic: {
		Common: 0,
		Epic: 350,
		Legendary: 400,
		Mythic: 150,
		Rare: 100,
		Uncommon: 0,
	},
	rare: {
		Common: 250,
		Epic: 100,
		Legendary: 32,
		Mythic: 8,
		Rare: 260,
		Uncommon: 350,
	},
	uncommon: {
		Common: 500,
		Epic: 45,
		Legendary: 12,
		Mythic: 3,
		Rare: 140,
		Uncommon: 300,
	},
};

/** An egg's own species and those of the one below it. */
function speciesOf(key: PetEggKey): PetSpecies[] {
	const at = PET_EGG_KEYS.indexOf(key);
	const ids = new Set(
		PET_EGG_KEYS.slice(Math.max(0, at - 1), at + 1).flatMap(
			(egg) => EGG_SPECIES_IDS[egg]
		)
	);
	return EGG_SPECIES.filter(({ id }) => ids.has(id));
}

/** The egg the shop sells: every species, at the odds it was sold with. */
export const SHOP_EGG_POOL: PetEggPool = {
	odds: PET_RARITY_ODDS,
	species: EGG_SPECIES,
};

export const PET_EGG_POOLS = Object.fromEntries(
	PET_EGG_KEYS.map((key) => [key, { odds: ODDS[key], species: speciesOf(key) }])
) as unknown as Readonly<Record<PetEggKey, PetEggPool>>;

/** What the egg with this item `function` gives. */
export function petEggPool(fn: string | null | undefined): PetEggPool {
	const key = petEggOf(fn);
	return key ? PET_EGG_POOLS[key] : SHOP_EGG_POOL;
}

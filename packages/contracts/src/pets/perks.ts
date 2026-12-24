// Levels and perks of a pet (#1608). A perk is counted in tenths of a percent
// (45 = 4.5 %), and all perks of a pet together never pass one cap. Nothing
// counts while the owner is AFK: whoever pays a perk out checks that.
import type { PetHunger } from "./care";
import {
	type PetGenes,
	type PetPerk,
	type PetRarity,
	petPerkKeys,
	petRarity,
} from "./genes";

/** XP a pet needs for level 1, 2, ... 10. One point is one minute it is worn in play. */
export const PET_LEVEL_XP = [
	0, 60, 180, 360, 600, 900, 1300, 1800, 2400, 3000,
] as const;
export const PET_LEVEL_MAX = PET_LEVEL_XP.length;

/** The level, 1 to 10, `xp` gives. */
export const petLevel = (xp: number): number =>
	Math.max(1, PET_LEVEL_XP.filter((needed) => xp >= needed).length);

/** XP the next level needs, or null at the top. */
export const petNextLevelXp = (xp: number): number | null =>
	PET_LEVEL_XP[petLevel(xp)] ?? null;

/** The one cap of all perks together, in tenths of a percent: 10 %. */
export const PET_PERK_CAP = 100;

/** What the perks of a fed level 10 pet add up to, in tenths of a percent. */
export const PET_PERK_TOTAL: Readonly<Record<PetRarity, number>> = {
	Common: 20,
	Epic: 60,
	Legendary: 80,
	Mythic: 100,
	Rare: 45,
	Uncommon: 30,
};

/** Perks in tenths of a percent; a perk that gives nothing is left out. */
export type PetPerks = Partial<Record<PetPerk, number>>;

/** Percent of the total a level 1 pet has; each level adds the same. */
const FIRST_LEVEL = 55;
const PER_LEVEL = 5;
/** Percent of the total the first of two perks has. */
const FIRST_PERK = 60;
/** What is left of a perk, in percent. */
const HUNGER_LEFT: Readonly<Record<PetHunger, number>> = {
	fed: 100,
	hungry: 50,
	starving: 0,
};

/** Lower `perks` to the shared cap, each by the same part. */
export function capPetPerks(perks: PetPerks): PetPerks {
	const entries = Object.entries(perks) as [PetPerk, number][];
	const total = entries.reduce((sum, [, value]) => sum + value, 0);
	if (total <= PET_PERK_CAP) {
		return perks;
	}
	return Object.fromEntries(
		entries.map(([key, value]) => [
			key,
			Math.floor((value * PET_PERK_CAP) / total),
		])
	);
}

/** The perks a pet gives now, by its genes, level and hunger, under the cap. */
export function petPerks(
	genes: PetGenes,
	level: number,
	hunger: PetHunger
): PetPerks {
	const keys = petPerkKeys(genes);
	const step = Math.min(PET_LEVEL_MAX, Math.max(1, level)) - 1;
	const total =
		PET_PERK_TOTAL[petRarity(genes)] *
		(FIRST_LEVEL + step * PER_LEVEL) *
		HUNGER_LEFT[hunger];
	const parts = keys.length > 1 ? [FIRST_PERK, 100 - FIRST_PERK] : [100];
	const perks = keys.map(
		(key, at) =>
			[key, Math.floor((total * (parts[at] ?? 0)) / 1_000_000)] as const
	);
	return capPetPerks(
		Object.fromEntries(perks.filter(([, value]) => value > 0))
	);
}

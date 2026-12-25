// The titles a pet earns by itself (#1949). They are free, belong to the pet
// and go wherever it goes: there is no item to sell or trade. Two of them
// follow from what the pet already stores, so every old pet has them too; the
// third is written on the pet when it hatches (`PetCopy.earned`).
//
// Pure data and functions, no zod: web, native and the server import this file.
import type { PetCopy } from "../pets";
import { PET_LEVEL_MAX, petLevel } from "./perks";

export const PET_EARNED_TITLE_KEYS = [
	"level-10",
	"hours-100",
	"first-mythic",
] as const;
export type PetEarnedTitleKey = (typeof PET_EARNED_TITLE_KEYS)[number];

export interface PetEarnedTitle {
	/** "RRGGBB". */
	colour: string;
	/** What the pet did for it, as the pet's page says it. */
	how: string;
	text: string;
}

export const PET_EARNED_TITLES: Readonly<
	Record<PetEarnedTitleKey, PetEarnedTitle>
> = {
	"first-mythic": {
		colour: "FF5AC8",
		how: "The first Mythic pet its owner hatched",
		text: "One In A Merasmillion",
	},
	"hours-100": {
		colour: "4BDEFF",
		how: "100 hours of play together",
		text: "Friends Since Respawn",
	},
	"level-10": {
		colour: "FFD700",
		how: "Reach level 10",
		text: "Top Of The Class",
	},
};

/** One XP is one minute together: 100 hours. */
export const PET_HOURS_TITLE_XP = 6000;

export const isPetEarnedTitleKey = (
	key: string | null | undefined
): key is PetEarnedTitleKey =>
	(PET_EARNED_TITLE_KEYS as readonly string[]).includes(key ?? "");

/** The titles this pet has earned, in the order of the list. */
export function earnedPetTitles(
	pet: Pick<PetCopy, "earned" | "xp">
): PetEarnedTitleKey[] {
	const xp = pet.xp ?? 0;
	const has: Readonly<Record<PetEarnedTitleKey, boolean>> = {
		"first-mythic": (pet.earned ?? []).includes("first-mythic"),
		"hours-100": xp >= PET_HOURS_TITLE_XP,
		"level-10": petLevel(xp) >= PET_LEVEL_MAX,
	};
	return PET_EARNED_TITLE_KEYS.filter((key) => has[key]);
}

/** The earned title this pet wears, or null: only one it really has. */
export function wornEarnedTitle(
	pet: Pick<PetCopy, "earned" | "title" | "xp">
): (PetEarnedTitle & { key: PetEarnedTitleKey }) | null {
	const key = pet.title;
	return isPetEarnedTitleKey(key) && earnedPetTitles(pet).includes(key)
		? { ...PET_EARNED_TITLES[key], key }
		: null;
}

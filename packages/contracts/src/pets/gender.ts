// The gender of a pet (#2017): male or female, half and half, rolled by the
// server when it hatches. It never changes, and it says nothing about perks,
// rarity or price. Breeding (./breeding) needs one of each.
//
// Pure data and functions, no zod: web, native and the server import this file.
import type { RandomSource } from "./genes";

export const PET_GENDERS = ["female", "male"] as const;
export type PetGender = (typeof PET_GENDERS)[number];

/** What stands beside a pet's name: the sign, always with the word. */
export const PET_GENDER_LABELS: Readonly<
	Record<PetGender, { sign: string; word: string }>
> = {
	female: { sign: "♀", word: "Female" },
	male: { sign: "♂", word: "Male" },
};

/** How many in a hundred pets are female; the others are male. */
export const PET_FEMALE_PCT = 50;

/** The gender of a new pet, from the server's fair generator. */
export const rollPetGender = (random: RandomSource): PetGender =>
	random() * 100 < PET_FEMALE_PCT ? "female" : "male";

/**
 * The gender of a stored pet. The pets from before genders have none stored:
 * theirs follows from the millisecond they hatched, which nobody could choose.
 * So it is half and half too, it never changes, and no stored pet is touched.
 */
export const petGender = ({
	born,
	gender,
}: {
	born: Date;
	gender?: string | null;
}): PetGender =>
	PET_GENDERS.find((one) => one === gender) ??
	(new Date(born).getTime() % 2 === 0 ? "female" : "male");

/** "♀ Female". */
export const petGenderText = (gender: PetGender): string =>
	`${PET_GENDER_LABELS[gender].sign} ${PET_GENDER_LABELS[gender].word}`;

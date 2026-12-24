// The picture of a pet species (#1608): one file for each species in the
// website's public/art/pets/items, named after the species. pet-picture.test.ts
// in apps/web keeps the files and the species list in step.
//
// Pure, no zod: web and native import this file.
import type { PetSpecies } from "./species";

const APOSTROPHES = /'/g;
const NOT_WORDS = /[^a-z0-9]+/g;
const OUTER_DASHES = /^-|-$/g;

/** "Cosmetic Case (Official)" is "cosmetic-case-official". */
const petSlug = (name: string): string =>
	name
		.toLowerCase()
		.replace(APOSTROPHES, "")
		.replace(NOT_WORDS, "-")
		.replace(OUTER_DASHES, "");

/** The `image` of a pet's item: a path on the website, as the catalogue has it. */
export const petPicture = ({ name }: Pick<PetSpecies, "name">): string =>
	`art/pets/items/${petSlug(name)}.webp`;

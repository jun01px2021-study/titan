// The Pet Egg and what pets eat (#1608), as catalogue items. The ensure job
// writes these definitions retired: no shop sells them and no chest drops them,
// but a copy staff give works. They go on sale when staff restore them in the
// item manager. Existing rows (and staff edits) stay. Pets themselves are not
// here: they are never sold (./pets/pet-def).
import { PET_EGG_ITEM_TYPE, PET_FOOD_ITEM_TYPE } from "@hype/contracts/pets";
import {
	PET_FOOD_KEYS,
	PET_FOOD_MAX,
	PET_FOODS,
	type PetFoodKey,
	petFoodFunction,
} from "@hype/contracts/pets/care";

import { type CatalogItemDef, ensureReleasedItems } from "./released-items";

/** The Pet Egg: a legacy id clear of every other item in the code. */
export const PET_EGG_ID = 14_200;

/** Cents for one point of food: a full pet costs 4 credits and lasts 8 hours. */
export const PET_FOOD_POINT_PRICE = 4;

/** Priced with the Trails and the Dud Nuke, at twice a Golden Key. */
const PET_EGG: CatalogItemDef = {
	description:
		"Hatches into one random pet. The species, the rarity and the looks are down to luck, and you see the odds before you hatch it.",
	function: "",
	image: "art/items/pet-egg.webp",
	legacyId: PET_EGG_ID,
	name: "Pet Egg",
	price: 9999,
	quality: "Rare",
	type: PET_EGG_ITEM_TYPE,
};

/** The id and first words of each food. Never reuse an id. */
const FOOD_ROWS: Readonly<Record<PetFoodKey, readonly [number, string]>> = {
	banana: [14_201, "The first one is already gone."],
	bread: [14_202, "Plain, and never teleported."],
	dalokohs: [14_203, "Chocolate that needs strong teeth."],
	fishcake: [14_204, "Mostly fish. Hardly a cake."],
	robo_sandvich: [14_205, "Extra oil, no olive."],
	sandvich: [14_206, "Share it, for once."],
	steak: [14_207, "Rare, and worth sitting still for."],
};

const food = (key: PetFoodKey): CatalogItemDef => {
	const { fill, name } = PET_FOODS[key];
	const [legacyId, words] = FOOD_ROWS[key];
	return {
		description: `${words} Feed it to a pet: it fills ${fill} of ${PET_FOOD_MAX}, and half as much again if it is the pet's favourite food.`,
		function: petFoodFunction(key),
		image: `art/items/pet-food-${key.replaceAll("_", "-")}.webp`,
		legacyId,
		name,
		price: fill * PET_FOOD_POINT_PRICE,
		quality: "Common",
		type: PET_FOOD_ITEM_TYPE,
	};
};

export const PET_ITEMS: readonly CatalogItemDef[] = [
	PET_EGG,
	...PET_FOOD_KEYS.map(food),
];

/** Adds the egg and the foods the catalog is missing, not on sale yet. */
export const ensurePetItems = (
	items: readonly CatalogItemDef[] = PET_ITEMS
): Promise<number> => {
	const retiredAt = new Date();
	return ensureReleasedItems(items.map((item) => ({ ...item, retiredAt })));
};

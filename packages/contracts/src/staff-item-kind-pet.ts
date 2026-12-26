// The "Pet food" and "Pet egg" kinds of the Staff Item Editor (#1608, #2001),
// apart from ./staff-item-kinds so that file stays short. A food's function is
// one of the foods of ./pets/care, an egg's one of the eggs of ./pets/eggs. The
// Pet Egg of the shop has none.

import { PET_EGG_ITEM_TYPE, PET_FOOD_ITEM_TYPE } from "./pets";
import { PET_FOOD_KEYS, petFoodFunction } from "./pets/care";
import { PET_EGG_KEYS, petEggFunction } from "./pets/eggs";
import type { ItemKindDef } from "./staff-item-kinds";

export const PET_FOOD_FUNCTION_FORMAT = new RegExp(
	`^(?:${PET_FOOD_KEYS.map(petFoodFunction).join("|")})$`
);

export const PET_FOOD_ITEM_KIND: ItemKindDef = {
	group: "other",
	id: "petFood",
	input: "petFood",
	label: "Pet food",
	types: [PET_FOOD_ITEM_TYPE],
};

export const PET_EGG_FUNCTION_FORMAT = new RegExp(
	`^(?:${PET_EGG_KEYS.map(petEggFunction).join("|")})$`
);

export const PET_EGG_ITEM_KIND: ItemKindDef = {
	group: "other",
	id: "petEgg",
	input: "petEgg",
	label: "Pet egg",
	types: [PET_EGG_ITEM_TYPE],
};

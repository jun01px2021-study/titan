// The "Pet food" kind of the Staff Item Editor (#1608), apart from
// ./staff-item-kinds so that file stays short. Its function is one of the
// foods of ./pets/care. A Pet Egg has no function, so it is an "Other" item.

import { PET_FOOD_ITEM_TYPE } from "./pets";
import { PET_FOOD_KEYS, petFoodFunction } from "./pets/care";
import type { ItemKindDef } from "./staff-item-kinds";

export const PET_FOOD_FUNCTION_FORMAT = new RegExp(
	`^(?:${PET_FOOD_KEYS.map(petFoodFunction).join("|")})$`
);

export const PET_FOOD_ITEM_KIND: ItemKindDef = {
	group: "other",
	hint: "What a pet eats. How much each food fills is set in the site's code.",
	id: "petFood",
	input: "petFood",
	label: "Pet food",
	types: [PET_FOOD_ITEM_TYPE],
};

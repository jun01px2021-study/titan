// The "Mini Hat" kind of the Staff Item Editor (#1998), apart from
// ./staff-item-kinds so that file stays short. Its function is one of the
// rows of ./mini-hats.

import { MINI_HAT_ITEM_TYPE } from "./mini-hat-type";
import type { ItemKindDef } from "./staff-item-kinds";

export const MINI_HAT_ITEM_KIND: ItemKindDef = {
	group: "cosmetic",
	id: "miniHat",
	input: "miniHat",
	label: "Mini Hat",
	types: [MINI_HAT_ITEM_TYPE],
};

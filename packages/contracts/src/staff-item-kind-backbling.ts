// The "Backbling" kind of the Staff Item Editor (#332), apart from
// ./staff-item-kinds so that file stays short. Its function is one of the
// rows of ./backblings.

import { BACKBLING_ITEM_TYPE } from "./backblings";
import type { ItemKindDef } from "./staff-item-kinds";

export const BACKBLING_ITEM_KIND: ItemKindDef = {
	group: "cosmetic",
	hint: "What the owner wears on their back.",
	id: "backbling",
	input: "backbling",
	label: "Backbling",
	types: [BACKBLING_ITEM_TYPE],
};

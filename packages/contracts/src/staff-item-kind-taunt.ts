// The "Taunt" kind of the Staff Item Editor (#1696), apart from
// ./staff-item-kinds so that file stays short. Its function is the slug of one
// of the taunts of ./taunts.

import type { ItemKindDef } from "./staff-item-kinds";
import { TAUNT_FUNCTION_FORMAT, TAUNT_ITEM_TYPE } from "./taunts";

export const TAUNT_ITEM_KIND: ItemKindDef = {
	functionFormat: TAUNT_FUNCTION_FORMAT,
	group: "cosmetic",
	hint: "A dance the player does in the game, by its name in the plugin. Only dances the servers have can be used.",
	id: "taunt",
	input: "sprite",
	label: "Taunt",
	types: [TAUNT_ITEM_TYPE],
};

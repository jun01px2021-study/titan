// The "AFK sprite" kind of the Staff Item Editor (#1435), apart from
// ./staff-item-kinds so that file stays short. Its function is one of the
// designs of ./afk-sprites.

import { AFK_SPRITE_ITEM_TYPE } from "./afk-sprites";
import type { ItemKindDef } from "./staff-item-kinds";

export const AFK_SPRITE_ITEM_KIND: ItemKindDef = {
	group: "cosmetic",
	hint: "The picture over the owner's head while they are AFK.",
	id: "afkSprite",
	input: "afkSprite",
	label: "AFK sprite",
	types: [AFK_SPRITE_ITEM_TYPE],
};

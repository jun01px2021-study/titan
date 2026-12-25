// The "Title" kind of the Staff Item Editor (#945), apart from
// ./staff-item-kinds so that file stays short. A title item is a "Player
// Title"; its function is the colour of the title, 6 hex digits without "#"
// like a name tag's, or a gradient spec ("sweep 7 RRGGBB RRGGBB ...",
// ./title-gradient, #1343). The game shows it lifted to read on black
// (./title-colour liftForGame). A "Building Title" (#1346, ./building-titles)
// takes one colour only and shows above the owner's Engineer buildings.

import { BUILDING_TITLE_ITEM_TYPE } from "./building-titles";
import { TITLE_ITEM_TYPE } from "./player-titles";
import type { ItemKindDef } from "./staff-item-kinds";

const HEX = "[0-9A-Fa-f]{6}";

/** One colour, or a gradient: sweep or pulse, seconds, 2 to 8 colours. */
export const TITLE_FUNCTION_FORMAT = new RegExp(
	`^(?:${HEX}|(?:sweep|pulse) \\d{1,2}(?:\\.\\d)? ${HEX}(?: ${HEX}){1,7})$`
);

export const TITLE_ITEM_KIND: ItemKindDef = {
	functionFormat: TITLE_FUNCTION_FORMAT,
	group: "cosmetic",
	id: "title",
	input: "color",
	label: "Title",
	types: [TITLE_ITEM_TYPE],
};

export const BUILDING_TITLE_ITEM_KIND: ItemKindDef = {
	group: "cosmetic",
	id: "buildingTitle",
	input: "color",
	label: "Building title",
	types: [BUILDING_TITLE_ITEM_TYPE],
};

// The "Paint can" kind of the Staff Item Editor (#1630), apart from
// ./staff-item-kinds so that file stays short. Its function is the paint: the
// key of a known paint (./item-paint: "titan-teal", or "custom" for the can
// that takes any colour), or for a can made in the Item Designer the colour or
// gradient itself, like a title's.
import { CUSTOM_PAINT_KEY, PAINT_CAN_TYPE, PAINT_CANS } from "./item-paint";
import { TITLE_FUNCTION_FORMAT } from "./staff-item-kind-title";
import type { ItemKindDef } from "./staff-item-kinds";

/** The keys a Paint Can names, the Custom Paint Can's first. */
export const PAINT_CAN_KEYS: readonly string[] = [
	CUSTOM_PAINT_KEY,
	...PAINT_CANS.map((can) => can.key),
];

/** A known paint's key, one colour, or a gradient. */
export const PAINT_FUNCTION_FORMAT = new RegExp(
	`^(?:${PAINT_CAN_KEYS.join("|")})$|${TITLE_FUNCTION_FORMAT.source}`
);

export const PAINT_CAN_ITEM_KIND: ItemKindDef = {
	group: "cosmetic",
	hint: "The paint in the can: a known paint, or a colour or gradient of its own. Used up on one name tag, title, trail or backbling.",
	id: "paintCan",
	input: "paint",
	label: "Paint can",
	types: [PAINT_CAN_TYPE],
};

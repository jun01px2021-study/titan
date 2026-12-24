// Paint Can shop items (#1357): one can per preset paint (PAINT_CANS,
// @hype/contracts/item-paint) and the Custom Paint Can, which takes any
// colour or gradient. The function is the paint key; ./paint.ts spends one
// can on a name tag, title, trail or backbling the owner holds.
// The ensure job writes them to the catalog; staff edits to existing rows stay.
import {
	CUSTOM_PAINT_CAN_NAME,
	CUSTOM_PAINT_KEY,
	PAINT_CAN_NAME_PREFIX,
	PAINT_CAN_TYPE,
	PAINT_CANS,
	PAINTABLE_WORDS,
	type PaintCan,
} from "@hype/contracts/item-paint";
import { StoreItemModel } from "@hype/db";

import { type CatalogItemDef, ensureReleasedItems } from "./released-items";

/**
 * Legacy id of the Custom Paint Can; the preset cans follow in PAINT_CANS
 * order (4101 on), clear of the building titles (4070-4074). A new preset is
 * appended to PAINT_CANS, so the ids already given never move.
 */
export const CUSTOM_PAINT_CAN_ID = 4100;
export const PAINT_CAN_FIRST_ID = 4101;

/** The legacy Name Dye picture: a paint can. */
const PAINT_CAN_IMAGE = "images/items/name_paint.png";

const isGradient = (spec: string): boolean => spec.includes(" ");

/**
 * Priced like Name Dye: a TF2 solid 2,999 credits, a team paint or a titan
 * solid 3,999, a titan gradient 9,999.
 */
function priceOf(can: PaintCan): Pick<CatalogItemDef, "price" | "quality"> {
	if (can.family === "titan" && isGradient(can.spec)) {
		return { price: 9999, quality: "Rare" };
	}
	if (can.family === "titan" || isGradient(can.spec)) {
		return { price: 3999, quality: "Uncommon" };
	}
	return { price: 2999, quality: "Common" };
}

const presetCan = (can: PaintCan, index: number): CatalogItemDef => ({
	description: `Use it on a ${PAINTABLE_WORDS} you own to paint it ${can.name}${isGradient(can.spec) ? ", a colour that moves" : ""}. Painting again replaces the colour; you can remove the paint at any time. The can is used up.`,
	function: can.key,
	image: PAINT_CAN_IMAGE,
	legacyId: PAINT_CAN_FIRST_ID + index,
	name: `${PAINT_CAN_NAME_PREFIX}${can.name}`,
	...priceOf(can),
	type: PAINT_CAN_TYPE,
});

/** The expensive one: any colour or gradient the owner picks. */
export const CUSTOM_PAINT_CAN: CatalogItemDef = {
	description: `Use it on a ${PAINTABLE_WORDS} you own to paint it any colour you pick, or a gradient of up to 8 colours that sweeps or pulses. Painting again replaces the colour; you can remove the paint at any time. The can is used up.`,
	function: CUSTOM_PAINT_KEY,
	image: PAINT_CAN_IMAGE,
	legacyId: CUSTOM_PAINT_CAN_ID,
	name: CUSTOM_PAINT_CAN_NAME,
	price: 49_999,
	quality: "Legendary",
	type: PAINT_CAN_TYPE,
};

export const PAINT_CAN_ITEMS: readonly CatalogItemDef[] = [
	CUSTOM_PAINT_CAN,
	...PAINT_CANS.map(presetCan),
];

/** What a can said before trails and backblings could be painted (#309). */
const OLD_WORDS = "Use it on a name tag or title you own";

/**
 * Adds the Paint Can items the catalog is missing, and names the new paintable
 * items on the cans it has. A description staff wrote themselves stays.
 */
export async function ensurePaintCanItems(
	items: readonly CatalogItemDef[] = PAINT_CAN_ITEMS
): Promise<number> {
	const added = await ensureReleasedItems(items);
	await StoreItemModel.updateMany(
		{ description: { $regex: `^${OLD_WORDS}` }, type: PAINT_CAN_TYPE },
		[
			{
				$set: {
					description: {
						$replaceOne: {
							find: OLD_WORDS,
							input: "$description",
							replacement: `Use it on a ${PAINTABLE_WORDS} you own`,
						},
					},
				},
			},
		],
		{ updatePipeline: true }
	);
	return added;
}

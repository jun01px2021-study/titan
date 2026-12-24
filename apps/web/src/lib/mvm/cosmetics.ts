// The cosmetics of a robot (#1961): the hats and miscs it wears, and the
// paint, Unusual effect and style of each. A .pop file names the item in
// `Item` and gives it its looks as `ItemAttributes`, which the game itself
// reads, so none of it needs Rafmod.

import { paintCan, teamPaint } from "@/components/tf2/paints";

import { itemKey } from "./item-names";
import { textOf } from "./key-nodes";
import { isKey, type KvNode } from "./keyvalues";
import {
	type AttributeRow,
	type Bot,
	type ItemAttributes,
	newId,
} from "./mission";
import { numberOf } from "./numbers";

/** The attributes that hold a cosmetic's looks. */
const PAINT = "set item tint RGB";
/** The side of a team paint that BLU wears, and robots are BLU. */
const PAINT_BLU = "set item tint RGB 2";
const EFFECT = "attach particle effect";
const STYLE = "item style override";
const LOOK_NAMES: ReadonlySet<string> = new Set(
	[PAINT, PAINT_BLU, EFFECT, STYLE].map((name) => name.toLowerCase())
);

export interface CosmeticLook {
	/** The Unusual effect, by TF2's number. */
	effect?: number;
	/** The colour it is on a BLU robot, 0xRRGGBB. */
	paint?: number;
	/** TF2 counts styles from 0. */
	style?: number;
}

const isRow = (row: AttributeRow, name: string) =>
	row.name.trim().toLowerCase() === name.toLowerCase();

const isFor = (entry: ItemAttributes, item: string) =>
	itemKey(entry.item) === itemKey(item);

/** The number an attribute has on the item; the game takes the last. */
function setValue(
	entries: readonly ItemAttributes[],
	item: string,
	name: string
): number | undefined {
	const row = entries
		.filter((entry) => isFor(entry, item))
		.flatMap((entry) => entry.attributes)
		.findLast((entry) => isRow(entry, name));
	return row ? (numberOf(row.value) ?? undefined) : undefined;
}

const LAST_COLOR = 0xff_ff_ff;

const isColor = (value: number | undefined): value is number =>
	Number.isInteger(value) && Number(value) > 0 && Number(value) <= LAST_COLOR;

/** How the item looks on the robot. Paint 0 and effect 0 are none. */
export function lookOf(
	entries: readonly ItemAttributes[],
	item: string
): CosmeticLook {
	const effect = setValue(entries, item, EFFECT);
	const paint = [PAINT_BLU, PAINT]
		.map((name) => setValue(entries, item, name))
		.find(isColor);
	const style = setValue(entries, item, STYLE);
	return {
		...(effect ? { effect } : {}),
		...(paint === undefined ? {} : { paint }),
		...(style === undefined ? {} : { style }),
	};
}

/**
 * The paint for the 3D stage. It swaps the RED side of a team paint for the
 * BLU one by itself, but a file that only sets the RED side gives a robot
 * exactly that colour: one step of blue off, the stage leaves it alone.
 */
export function stagePaint(paint: number): number {
	return teamPaint(paint, "blu") === paint ? paint : paint + 1;
}

/** The rows with one set to a value, in its place, or taken out. */
function withRow(
	rows: readonly AttributeRow[],
	name: string,
	value: number | undefined
): AttributeRow[] {
	if (value === undefined) {
		return rows.filter((row) => !isRow(row, name));
	}
	const last = rows.findLast((row) => isRow(row, name));
	return last
		? rows.map((row) => (row === last ? { ...row, value: `${value}` } : row))
		: [...rows, { id: newId(), name, value: `${value}` }];
}

/** The attribute values a change of looks writes, and those it takes out. */
function valuesOf(
	look: CosmeticLook
): (readonly [name: string, value: number | undefined])[] {
	const can = paintCan(look.paint);
	return [
		...("paint" in look
			? ([
					[PAINT, can?.color ?? look.paint],
					[PAINT_BLU, can?.blu],
				] as const)
			: []),
		...("effect" in look ? ([[EFFECT, look.effect]] as const) : []),
		...("style" in look ? ([[STYLE, look.style]] as const) : []),
	];
}

/**
 * The attributes with new looks on one item. A look left out of `look` stays
 * as it is; one that is there as undefined is taken off. Every other
 * attribute stays, and an item left with none loses its block.
 */
export function withLook(
	entries: readonly ItemAttributes[],
	item: string,
	look: CosmeticLook
): ItemAttributes[] {
	const values = valuesOf(look);
	const all = entries.some((entry) => isFor(entry, item))
		? entries
		: [...entries, { attributes: [], id: newId(), item }];
	// The game reads the blocks in order, so the last one counts.
	const target = all.findLast((entry) => isFor(entry, item));
	const changed = (entry: ItemAttributes): ItemAttributes => ({
		...entry,
		attributes: values.reduce<AttributeRow[]>(
			(rows, [name, value]) =>
				value === undefined || entry === target
					? withRow(rows, name, value)
					: rows,
			entry.attributes
		),
	});
	return all
		.map((entry) => (isFor(entry, item) ? changed(entry) : entry))
		.filter((entry) => entry.attributes.length > 0 || !isFor(entry, item));
}

/** Whether a row sets a look: a paint, an Unusual effect or a style. */
export const isLook = ({ name }: Pick<AttributeRow, "name">): boolean =>
	LOOK_NAMES.has(name.trim().toLowerCase());

/** Whether a block only sets looks, which the Cosmetics tab has. */
export const onlyLooks = ({ attributes }: ItemAttributes): boolean =>
	attributes.length > 0 && attributes.every(isLook);

/** What changes on a robot that takes an item off, looks and all. */
export const withoutCosmetic = (
	{ itemAttributes, items }: Pick<Bot, "itemAttributes" | "items">,
	item: string
): Pick<Bot, "itemAttributes" | "items"> => ({
	itemAttributes: withLook(itemAttributes, item, {
		effect: undefined,
		paint: undefined,
		style: undefined,
	}),
	items: items.filter((other) => itemKey(other) !== itemKey(item)),
});

/** A cosmetic and the parts of the body it takes; none when not known. */
export interface Placed {
	name: string;
	regions: readonly string[];
}

/** The cosmetics that take the same place, two by two. */
export const samePlace = (
	worn: readonly Placed[]
): (readonly [a: string, b: string])[] =>
	worn.flatMap((a, at) =>
		worn
			.slice(at + 1)
			.filter((b) => a.regions.some((region) => b.regions.includes(region)))
			.map((b) => [a.name, b.name] as const)
	);

/** The model file a robot has in place of its class's (Rafmod); "" without. */
export const customModelOf = (extra: readonly KvNode[]): string =>
	textOf(extra.findLast((node) => isKey(node, "UseCustomModel"))).trim();

/** Whether a robot is the player's own model, not a robot (Rafmod). */
export const isHuman = (extra: readonly KvNode[]): boolean =>
	(numberOf(textOf(extra.findLast((node) => isKey(node, "UseHumanModel")))) ??
		0) !== 0;

// Paint Cans (#1357), like TF2's paint, for name tags, titles, trails and
// backblings (#309). A Paint Can used on an owned copy recolours that one copy;
// painting again overwrites the colour and removing the paint restores the
// item's own colour.
// The Custom Paint Can takes any colour or gradient instead of a preset. A can
// made in the Item Designer (#1630) holds one colour or gradient of its own.
//
// A paint travels as one colour spec, the same as a title item's `function`
// (#1343): "RRGGBB" for a solid colour, or a gradient spec
// "<mode> <period> <RRGGBB> <RRGGBB>..." (./title-gradient). The paint on an
// inventory copy (`InventoryItem.paint`) is its can's key plus that spec, so
// the site, the API and the game plugins all read the same two strings.
//
// Pure data and functions: web, native, the server and the game contract
// import this file.
import type { NameTag } from "./name-tags";
import { isTitleItemType } from "./player-titles";
import { PAINTS } from "./tf2-trading/paints";
import {
	formatTitleGradient,
	parseTitleGradient,
	type TitleGradient,
	titleGradientColourAt,
} from "./title-gradient-spec";

/**
 * The store item type of every Paint Can. Its `function` is the paint key, or
 * the spec itself for a can made in the Item Designer.
 */
export const PAINT_CAN_TYPE = "Paint Can";

/** The key of the Custom Paint Can: any colour or gradient. */
export const CUSTOM_PAINT_KEY = "custom";

/**
 * Items whose picture and model a paint tints (#309): the game multiplies their
 * own colours by the paint's (titan-effects/paint.sp), and so does the site. A
 * type is only listed when the plugin that draws it takes a colour.
 */
export const TINTED_TYPES = ["Trail", "Backbling"] as const;

/**
 * Item types a Paint Can can be used on: the name tag and the title types
 * ("Player Title", like TITLE_ITEM_TYPE in ./player-titles), whose words take
 * the colour, and the tinted ones. Limited and Signature name tags count too:
 * see isPaintableItemType.
 */
export const PAINTABLE_TYPES = [
	"Name Tag",
	"Player Title",
	...TINTED_TYPES,
] as const;
export type PaintableType = (typeof PAINTABLE_TYPES)[number];

export interface PaintCan {
	/** Where the paint comes from: TF2's paint list or titan's own colours. */
	family: "tf2" | "titan";
	/** Stable key, kebab case: the Paint Can item's `function`. */
	key: string;
	/** Shown on the can and in the "Paint Color: ..." line. */
	name: string;
	/** "RRGGBB" or a gradient spec. */
	spec: string;
}

/** The paint on one inventory copy of a paintable item. */
export interface ItemPaint {
	/** The can's key, or CUSTOM_PAINT_KEY. */
	key: string;
	/** "RRGGBB" or a gradient spec, already valid (`parsePaintSpec`). */
	spec: string;
}

const hex = (value: number): string =>
	value.toString(16).padStart(6, "0").toUpperCase();

const DROPPED = /['.]/g;
const NOT_WORD = /[^a-z0-9]+/g;
const EDGE_DASH = /^-|-$/g;

const kebab = (name: string): string =>
	name
		.toLowerCase()
		.replace(DROPPED, "")
		.replace(NOT_WORD, "-")
		.replace(EDGE_DASH, "");

/**
 * TF2's paints. A team paint (a RED and a BLU colour) pulses slowly between
 * its two colours, so a name shows both teams' shade.
 */
const TF2_CANS: readonly PaintCan[] = PAINTS.map((paint) => ({
	family: "tf2" as const,
	key: kebab(paint.name),
	name: paint.name,
	spec:
		paint.blu === undefined
			? hex(paint.id)
			: formatTitleGradient({
					mode: "pulse",
					period: 6,
					stops: [hex(paint.id), hex(paint.blu)],
				}),
}));

/** titan's own paints: two solids and three gradients. */
const TITAN_CANS: readonly PaintCan[] = [
	{ family: "titan", key: "titan-teal", name: "Titan Teal", spec: "4FE3D0" },
	{
		family: "titan",
		key: "uber-violet",
		name: "Uber Violet",
		spec: "A77BFF",
	},
	{
		family: "titan",
		key: "aurora",
		name: "Aurora",
		spec: "sweep 8 4FE3D0 7FB2FF B48CFF",
	},
	{
		family: "titan",
		key: "ember",
		name: "Ember",
		spec: "sweep 6 FF6A3D FFB347 FFE08A",
	},
	{
		family: "titan",
		key: "kritz-candy",
		name: "Kritz Candy",
		spec: "pulse 5 FF7AC8 8AD8FF",
	},
];

/** Every preset Paint Can, TF2's list first. */
export const PAINT_CANS: readonly PaintCan[] = [...TF2_CANS, ...TITAN_CANS];

const CANS_BY_KEY = new Map(PAINT_CANS.map((can) => [can.key, can]));

/** A preset can by key; undefined for CUSTOM_PAINT_KEY and unknown keys. */
export const paintCanByKey = (key: string): PaintCan | undefined =>
	CANS_BY_KEY.get(key);

const SOLID = /^#?([0-9a-f]{6})$/i;

/** A paint spec made valid: "RRGGBB" upper case or a clamped gradient spec. */
export function parsePaintSpec(spec: string | null | undefined): string | null {
	const solid = SOLID.exec((spec ?? "").trim())?.[1];
	if (solid) {
		return solid.toUpperCase();
	}
	const gradient = parseTitleGradient(spec);
	return gradient ? formatTitleGradient(gradient) : null;
}

/** The gradient of a paint, null for a solid paint. */
export const paintGradient = (paint: ItemPaint): TitleGradient | null =>
	parseTitleGradient(paint.spec);

/** The solid colour of a paint ("RRGGBB"), null for a gradient paint. */
export const paintSolid = (paint: ItemPaint): string | null =>
	SOLID.exec(paint.spec)?.[1]?.toUpperCase() ?? null;

/**
 * The paint a can puts on an item: the preset's spec, for the Custom Paint
 * Can the chosen spec, and for a designed can (its key is a spec) that spec,
 * kept under the custom key so everything that reads a paint already knows it.
 * Null when the key or the custom spec is not valid.
 */
export function paintFromCan(
	key: string,
	customSpec?: string | null
): ItemPaint | null {
	if (key === CUSTOM_PAINT_KEY) {
		const spec = parsePaintSpec(customSpec);
		return spec ? { key, spec } : null;
	}
	const can = paintCanByKey(key);
	if (can) {
		return { key, spec: can.spec };
	}
	const own = parsePaintSpec(key);
	return own ? { key: CUSTOM_PAINT_KEY, spec: own } : null;
}

/** The paint's name for the "Paint Color: ..." line. */
export function paintName(paint: ItemPaint): string {
	const can = paintCanByKey(paint.key);
	if (can) {
		return can.name;
	}
	const solid = paintSolid(paint);
	return solid ? `Custom #${solid}` : "Custom gradient";
}

/** The line a painted item shows, like TF2's: "Paint Color: Pink as Hell". */
export const paintLine = (paint: ItemPaint): string =>
	`Paint Color: ${paintName(paint)}`;

/** Can a Paint Can be used on an item of this type? */
export const isPaintable = (itemType: string): itemType is PaintableType =>
	(PAINTABLE_TYPES as readonly string[]).includes(itemType);

/**
 * The colour spec an item shows: its paint's spec when painted, else its own
 * `function` colour (a name tag's "RRGGBB" or a title's solid or gradient).
 */
export const shownColourSpec = (item: {
	function?: string | null;
	paint?: ItemPaint | null;
}): string => item.paint?.spec ?? item.function ?? "";

/** The custom paint picker's starting value: a two-colour sweep. */
export const DEFAULT_CUSTOM_SPEC = "sweep 7 4FE3D0 B48CFF";

/* ------------------------------ stored items ------------------------------- */

/** Item names of the preset cans: "Paint Can: Pink as Hell". */
export const PAINT_CAN_NAME_PREFIX = "Paint Can: ";

/** The item name of the Custom Paint Can. */
export const CUSTOM_PAINT_CAN_NAME = "Custom Paint Can";

/**
 * Is an item of this stored type words in a colour, which a paint replaces?
 * Every name tag type ("Name Tag", "Limited Name Tag", "Signature Name Tag")
 * and the title type ("Player Title", ./player-titles). Never a Passive Name
 * Tag or a Building Title.
 */
export function isColouredTextType(type: string | null | undefined): boolean {
	const t = type ?? "";
	return (
		(t.includes("Name Tag") && !t.includes("Passive")) || isTitleItemType(t)
	);
}

/** Does a paint tint the picture and model of this item type (#309)? */
export const isTintedItemType = (type: string | null | undefined): boolean =>
	(TINTED_TYPES as readonly string[]).includes((type ?? "").trim());

/**
 * Can a Paint Can be used on an item of this stored type? PAINTABLE_TYPES and
 * their variants (the game's Paint_IsTarget agrees).
 */
export const isPaintableItemType = (type: string | null | undefined): boolean =>
	isColouredTextType(type) || isTintedItemType(type);

/** The paintable items in words: "a name tag, title, trail or backbling". */
export const PAINTABLE_WORDS = "name tag, title, trail or backbling";

/* ------------------------------ found painted ------------------------------ */

/**
 * Chance in percent that a paintable item from a chest comes out painted
 * (#309). The shop never sells a painted copy.
 */
export const FOUND_PAINT_CHANCE_PCT = 5;

/** The steps of hue a found paint can have: every one is a colour of its own. */
export const FOUND_PAINT_HUES = 360;

/**
 * The paint of hue `hue` (0 to 359) on a found copy: full colour and bright
 * (HSL 100%, 70%), so words read on black and a tinted picture never turns dark.
 */
export function foundPaint(hue: number): ItemPaint {
	const channel = (shift: number): string => {
		const k = (shift + hue / 30) % 12;
		const part = 0.7 - 0.3 * Math.max(-1, Math.min(k - 3, 9 - k, 1));
		return Math.round(part * 255)
			.toString(16)
			.padStart(2, "0")
			.toUpperCase();
	};
	return {
		key: CUSTOM_PAINT_KEY,
		spec: `${channel(0)}${channel(8)}${channel(4)}`,
	};
}

/** The RGB a paint tints with at `time` seconds, 0 to 255 per channel; white without one. */
export function paintTintAt(
	spec: string | null | undefined,
	time = 0
): readonly [number, number, number] {
	const gradient = parseTitleGradient(spec);
	const colour = gradient
		? titleGradientColourAt(gradient, time)
		: SOLID.exec((spec ?? "").trim())?.[1];
	const value = Number.parseInt((colour ?? "ffffff").replace("#", ""), 16);
	return [
		Math.floor(value / 0x1_00_00) % 256,
		Math.floor(value / 0x1_00) % 256,
		value % 256,
	];
}

/**
 * The paint key of a Paint Can item (its `function`): a known paint's key,
 * the custom key, or a designed can's own spec. Null when the item is not a
 * Paint Can or its function is none of these.
 */
export function paintCanKeyOf(item: {
	function?: string | null;
	type?: string | null;
}): string | null {
	if ((item.type ?? "").trim() !== PAINT_CAN_TYPE) {
		return null;
	}
	const key = (item.function ?? "").trim();
	return key === CUSTOM_PAINT_KEY || paintCanByKey(key)
		? key
		: parsePaintSpec(key);
}

/** The paint of an inventory copy as the API sends it (`InventoryRow.paint`). */
export interface ItemPaintView extends ItemPaint {
	/** When it was painted, ISO 8601. */
	at: string;
}

/**
 * The one colour of a paint, "RRGGBB": the solid colour, or the first stop
 * of a gradient (what a surface that cannot animate shows).
 */
export function paintColour(paint: ItemPaint): string {
	const solid = paintSolid(paint);
	if (solid) {
		return solid;
	}
	return paintGradient(paint)?.stops[0]?.toUpperCase() ?? "";
}

/**
 * A worn name tag as its painted copy shows it: the paint's colour over the
 * whole tag (the coded runs of the item name give way, like TF2 paint over
 * the item's own colours) and, for a gradient paint, its spec in `gradient`.
 * An unpainted tag comes back as it was.
 */
export function paintedTag(
	tag: NameTag,
	paint: ItemPaint | null | undefined
): NameTag {
	if (!paint) {
		return tag;
	}
	const colour = paintColour(paint);
	if (!colour) {
		return tag;
	}
	const gradient = paintGradient(paint);
	return {
		color: colour.toLowerCase(),
		...(gradient ? { gradient: formatTitleGradient(gradient) } : {}),
		text: tag.text,
	};
}

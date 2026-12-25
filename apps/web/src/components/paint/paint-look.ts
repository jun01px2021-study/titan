// How the site draws Paint Cans and painted items (#1357): which can an item
// is, the CSS of a paint's swatch and the copies a can can be used on. The
// paint data itself (the cans, an item's paint, the "Paint Color" line) is
// @hype/contracts/item-paint; this file only adds what drawing needs.
// Pure: no React.
import { plainText } from "@hype/contracts/colour-codes";
import {
	CUSTOM_PAINT_KEY,
	type ItemPaint,
	type ItemPaintView,
	isPaintableItemType,
	isTintedItemType,
	PAINT_CAN_TYPE,
	PAINT_CANS,
	type PaintCan,
	paintCanByKey,
	parsePaintSpec,
} from "@hype/contracts/item-paint";
import { isTitleItemType } from "@hype/contracts/player-titles";
import {
	parseTitleGradient,
	type TitleGradient,
} from "@hype/contracts/title-gradient-spec";

/** An inventory copy as the API sends it, with its paint (#1357). */
export type Painted<T> = T & { paint?: ItemPaint | null };

/**
 * The look of the Custom Paint Can itself: every colour at once, moving,
 * because it holds whichever colour its owner picks.
 */
export const CUSTOM_CAN_SPEC = "sweep 6 FF6A88 FFD166 7CF2B0 6FA8FF C58BFF";

/** A Paint Can as drawn: a preset, the Custom Paint Can, or a designed can. */
export interface CanLook {
	/** The preset, null for the Custom Paint Can and a designed can (#1630). */
	can: PaintCan | null;
	/** The preset's key, CUSTOM_PAINT_KEY, or a designed can's own spec. */
	key: string;
	/** "Pink as Hell", or "Custom" for the Custom Paint Can. */
	name: string;
	/** What the can shows: its paint, or CUSTOM_CAN_SPEC. */
	spec: string;
}

const CUSTOM_LOOK: CanLook = {
	can: null,
	key: CUSTOM_PAINT_KEY,
	name: "Custom",
	spec: CUSTOM_CAN_SPEC,
};

const NAME_PREFIX = /^(?:paint can|paint|name paint)\s*[:\-–]\s*/i;
const NAME_SUFFIX = /\s+paint can$/i;
const CUSTOM_NAME = /\bcustom\b/i;

const lookOf = (can: PaintCan): CanLook => ({
	can,
	key: can.key,
	name: can.name,
	spec: can.spec,
});

/** Is it the Custom Paint Can, whose owner picks the colour? */
export const isCustomCan = (look: CanLook): boolean =>
	look.key === CUSTOM_PAINT_KEY;

/** Is this item type a Paint Can? */
export const isPaintCanType = (type: string | null | undefined): boolean =>
	(type ?? "").trim() === PAINT_CAN_TYPE;

/**
 * Which can an item is: by its key (the item's `function`, or a shop item's
 * `effect`), else by its name ("Paint Can: Pink as Hell", "Pink as Hell"),
 * since a shop item does not always carry its function. Null when it is
 * not a Paint Can at all.
 */
export function canLookOf(item: {
	effect?: string | null;
	function?: string | null;
	name?: string | null;
	type?: string | null;
}): CanLook | null {
	if (!isPaintCanType(item.type)) {
		return null;
	}
	const name = plainText(item.name ?? "").trim();
	const bare = name.replace(NAME_PREFIX, "").replace(NAME_SUFFIX, "");
	for (const raw of [item.function, item.effect]) {
		const key = (raw ?? "").trim().toLowerCase();
		if (key === CUSTOM_PAINT_KEY) {
			return CUSTOM_LOOK;
		}
		const can = key ? paintCanByKey(key) : undefined;
		if (can) {
			return lookOf(can);
		}
		// A can made in the Item Designer holds its paint itself.
		const own = parsePaintSpec(raw);
		if (own) {
			return { can: null, key: own, name: bare, spec: own };
		}
	}
	const named = PAINT_CANS.find(
		(can) => can.name.toLowerCase() === bare.toLowerCase()
	);
	if (named) {
		return lookOf(named);
	}
	// A can this build does not know (a preset added later) has no paint to
	// show, so it is drawn as a plain item rather than with a guessed colour.
	return CUSTOM_NAME.test(name) ? CUSTOM_LOOK : null;
}

/** Is it TF2's team paint: a RED and a BLU colour, pulsing? */
export const isTeamPaint = (look: CanLook): boolean =>
	look.can?.family === "tf2" && parseTitleGradient(look.spec) !== null;

/** The gradient of a colour spec, null for a solid colour or nonsense. */
export const specGradient = (spec: string | null | undefined) =>
	parseTitleGradient(spec);

/** The solid colour of a spec as "#RRGGBB", null for a gradient. */
export function specSolid(spec: string | null | undefined): string | null {
	const valid = parsePaintSpec(spec);
	return valid && !parseTitleGradient(valid) ? `#${valid}` : null;
}

/** The colour stops of a gradient as CSS, closing on the first. */
export const gradientCss = (gradient: TitleGradient, angle = 90): string =>
	`linear-gradient(${angle}deg, ${[...gradient.stops, gradient.stops[0]]
		.map((stop) => `#${stop}`)
		.join(", ")})`;

/**
 * A still swatch of a paint as a CSS `background`: the colour, or the
 * gradient's stops. "" when the spec is not a paint.
 */
export function paintBackground(spec: string | null | undefined): string {
	const gradient = parseTitleGradient(spec);
	if (gradient) {
		return gradientCss(gradient);
	}
	return specSolid(spec) ?? "";
}

/** The first colour a paint shows ("#RRGGBB"), for one-colour surfaces. */
export function paintFirstColour(spec: string | null | undefined): string {
	const gradient = parseTitleGradient(spec);
	if (gradient) {
		return `#${gradient.stops[0]}`;
	}
	return specSolid(spec) ?? "#FFFFFF";
}

/** Can a Paint Can be used on this item type? The server's own rule. */
export const takesPaint = isPaintableItemType;

/** What a paintable item is, in a word or two: "Title", "Name tag", "Trail". */
export const paintedKind = (type: string): string => {
	if (isTitleItemType(type)) {
		return "Title";
	}
	return isTintedItemType(type) ? type.trim() : "Name tag";
};

/**
 * A copy as it looks in the colour `spec`, for a picture of it: words are
 * drawn in that colour, a trail or backbling is tinted with it (#309).
 */
export function inColour<
	T extends {
		function?: string | null;
		paint?: ItemPaintView | null;
		type: string;
	},
>(item: T, spec: string) {
	if (!isTintedItemType(item.type)) {
		return { ...item, function: spec, paint: null };
	}
	const valid = parsePaintSpec(spec);
	return {
		...item,
		paint: valid ? { at: "", key: CUSTOM_PAINT_KEY, spec: valid } : null,
	};
}

const TAG_PREFIX = /^(?:limited |signature )?name tag:\s*/i;
const TITLE_PREFIX = /^(?:player )?title:\s*/i;
const TINTED_PREFIX = /^(?:trail|backbling):\s*/i;

/** The words a name tag or title shows, or what a trail is called: the name without the kind and "*". */
export const shownWords = (name: string): string =>
	plainText(name)
		.replace(TAG_PREFIX, "")
		.replace(TITLE_PREFIX, "")
		.replace(TINTED_PREFIX, "")
		.replaceAll("*", "")
		.trim();

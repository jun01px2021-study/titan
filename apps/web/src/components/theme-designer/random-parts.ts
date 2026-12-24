// The parts of a "Surprise me" look (#1887): cards, layout, moves, effects, the
// finish of the scene and the extra colors. Every amount stays where it still
// looks good, well inside of what a member may set by hand.
import {
	type EffectItem,
	freshEffect,
	THEME_EFFECTS,
} from "@hype/contracts/theme-effects";
import {
	THEME_EXTRA_KEYS,
	THEME_MOTIONS,
	type ThemeExtraKey,
	type ThemeLook,
	type ThemePalette,
} from "@hype/contracts/theme-look";
import {
	CARD_STYLES,
	type CardAmount,
	type CardStyle,
	THEME_LAYOUTS,
	THEME_MOVES,
} from "@hype/contracts/theme-parts";
import type { ThemeEffect, ThemeFinish } from "@hype/contracts/theme-scenery";
import { THEME_PATTERNS } from "@hype/contracts/theme-scenes";
import { parseHex, toHexString } from "@hype/ui/lib/color";

import type { ColorSet } from "./design-model";
import { withEffects } from "./effect-model";
import { withCards, withLayout, withMove } from "./parts-model";
import {
	maybe,
	pick,
	pickNew,
	type Random,
	type Range,
	some,
	within,
} from "./random-pick";

const WHITE = "#ffffff";

/* --------------------------------- cards --------------------------------- */

const CARDS_CHANCE = 0.8;
const CARD_RANGES: Readonly<
	Record<CardStyle, Readonly<Record<CardAmount, Range>>>
> = {
	glass: {
		alpha: [35, 65],
		blur: [8, 20],
		border: [1, 2],
		corners: [12, 30],
		page: [45, 70],
		shadow: [20, 60],
	},
	metal: {
		alpha: [85, 100],
		blur: [0, 10],
		border: [1, 3],
		corners: [2, 14],
		page: [75, 100],
		shadow: [30, 65],
	},
	outline: {
		alpha: [0, 30],
		blur: [4, 14],
		border: [1, 3],
		corners: [0, 24],
		page: [70, 95],
		shadow: [0, 15],
	},
	paper: {
		alpha: [95, 100],
		blur: [0, 8],
		border: [1, 1],
		corners: [0, 8],
		page: [85, 100],
		shadow: [10, 40],
	},
	solid: {
		alpha: [80, 100],
		blur: [4, 14],
		border: [0, 2],
		corners: [4, 28],
		page: [65, 100],
		shadow: [0, 50],
	},
};

/** The look with cards in another style than before, or with plain ones. */
export function withRandomCards(
	look: ThemeLook,
	before: ThemeLook | undefined,
	random: Random
): ThemeLook {
	const styles = CARD_STYLES.filter((one) => one !== before?.cards?.style);
	const style = maybe(styles, CARDS_CHANCE, random);
	if (!style) {
		return withCards(look, undefined);
	}
	const amount = (key: CardAmount) => within(CARD_RANGES[style][key], random);
	return withCards(look, {
		alpha: amount("alpha"),
		blur: amount("blur"),
		border: amount("border"),
		corners: amount("corners"),
		page: amount("page"),
		shadow: amount("shadow"),
		style,
	});
}

/* ---------------------------- layout and moves ---------------------------- */

const BANNER_CHANCE = 0.6;
const PLACE_CHANCE = 0.6;
const SHAPE_CHANCE = 0.75;

/** The look with the top of its profile laid out in another way. */
export function withRandomLayout(look: ThemeLook, random: Random): ThemeLook {
	const { banner, frame } = look.pieces;
	// A banner of their own is shown, and a frame keeps the picture round.
	const banners = THEME_LAYOUTS.banner.filter(
		(height) => !(banner && height === "none")
	);
	const shapes = frame ? [] : THEME_LAYOUTS.shape;
	const placed = withLayout(
		withLayout(look, "banner", maybe(banners, BANNER_CHANCE, random)),
		"place",
		maybe(THEME_LAYOUTS.place, PLACE_CHANCE, random)
	);
	return withLayout(placed, "shape", maybe(shapes, SHAPE_CHANCE, random));
}

const MOVE_CHANCE = 0.65;

/** The look with moves for its buttons, its cards and when it opens. */
export function withRandomMoves(look: ThemeLook, random: Random): ThemeLook {
	const { button, card, entrance } = THEME_MOVES;
	const answering = withMove(
		withMove(look, "button", maybe(button, MOVE_CHANCE, random)),
		"card",
		maybe(card, MOVE_CHANCE, random)
	);
	return withMove(answering, "entrance", maybe(entrance, MOVE_CHANCE, random));
}

/* --------------------------------- effects -------------------------------- */

/** How many effects move: mostly one, now and then two or none. */
const EFFECT_COUNTS = [0, 0, 0, 1, 1, 1, 1, 2] as const;
/** How often a look without effects has one of the first ones there were. */
const MOTION_CHANCE = 0.5;
const EFFECT_COLOR_CHANCE = 0.35;
const EFFECT_RANGES = {
	amount: [25, 70],
	/** Two at once are calmer. */
	amountOfTwo: [20, 40],
	size: [80, 135],
	speed: [60, 135],
	/** How far it turns away from its usual direction. */
	turn: [-25, 25],
} as const satisfies Record<string, Range>;

/** Up to two effects that go together, not the ones from before. */
function randomEffects(before: ThemeLook | undefined, random: Random) {
	const worn = new Set(before?.effects?.map(({ id }) => id));
	const count = pick(EFFECT_COUNTS, random) ?? 0;
	const first =
		count > 0
			? pickNew(THEME_EFFECTS, ({ id }) => worn.has(id), random)
			: undefined;
	if (!first) {
		return [];
	}
	const friends = THEME_EFFECTS.filter(
		({ group, id }) => group === first.group && id !== first.id
	);
	return [first, ...some(friends, count - 1, random)];
}

/**
 * The look with something that moves over its scene. One thing at a time: an
 * effect from the shop, one of the first motions, or effects.
 */
export function withRandomEffects(
	look: ThemeLook,
	before: ThemeLook | undefined,
	colors: readonly string[],
	random: Random
): ThemeLook {
	if (look.pieces.effect) {
		return { ...withEffects(look, []), motion: "none" };
	}
	const items = randomEffects(before, random);
	if (items.length === 0) {
		const motion = maybe(THEME_MOTIONS, MOTION_CHANCE, random) ?? "none";
		return { ...withEffects(look, []), motion };
	}
	const amounts =
		items.length > 1 ? EFFECT_RANGES.amountOfTwo : EFFECT_RANGES.amount;
	const set = (item: EffectItem): ThemeEffect => {
		const fresh = freshEffect(item);
		const turn =
			item.direction === undefined ? 0 : within(EFFECT_RANGES.turn, random);
		const color = maybe(colors, EFFECT_COLOR_CHANCE, random);
		return {
			amount: within(amounts, random),
			...(color ? { color } : {}),
			direction: (fresh.direction + turn + 360) % 360,
			id: item.id,
			size: within(EFFECT_RANGES.size, random),
			speed: within(EFFECT_RANGES.speed, random),
		};
	};
	return { ...withEffects(look, items.map(set)), motion: "none" };
}

/* --------------------------------- finish --------------------------------- */

const FINISH_COUNTS = [0, 1, 1, 2] as const;
const FINISH: Readonly<
	Record<
		keyof ThemeFinish,
		(colors: readonly string[], random: Random) => ThemeFinish
	>
> = {
	blur: (_colors, random) => ({ blur: within([2, 8], random) }),
	dark: (_colors, random) => ({ dark: within([2, 7], random) * 5 }),
	depth: (_colors, random) => ({ depth: within([2, 18], random) * 5 }),
	pattern: (colors, random) => ({
		pattern: {
			amount: within([8, 26], random),
			color: pick([...colors, WHITE], random) ?? WHITE,
			id: pick(THEME_PATTERNS, random)?.id ?? "dots",
			size: within([6, 20], random) * 10,
		},
	}),
	tint: (colors, random) => ({
		tint: {
			amount: within([10, 32], random),
			color: pick(colors, random) ?? WHITE,
		},
	}),
};
const FINISH_PARTS = Object.keys(FINISH) as (keyof ThemeFinish)[];

/** The look with up to two changes to the picture of its scene. */
export function withRandomFinish(
	{ finish: _old, ...look }: ThemeLook,
	colors: readonly string[],
	random: Random
): ThemeLook {
	const moves =
		look.effects !== undefined ||
		look.motion !== "none" ||
		look.pieces.effect !== undefined;
	const parts = FINISH_PARTS.filter(
		(part) =>
			// Nobody sees a blend that is blurred, and one thing moves at a time.
			!(
				(part === "blur" && look.scene.kind === "blend") ||
				(part === "depth" && moves)
			)
	);
	const count = pick(FINISH_COUNTS, random) ?? 0;
	let finish: ThemeFinish = {};
	for (const part of some(parts, count, random)) {
		finish = { ...finish, ...FINISH[part](colors, random) };
	}
	return count > 0 ? { ...look, finish } : look;
}

/* ------------------------------ extra colors ------------------------------ */

/** `from` with a share, from 0 to 1, of `to` in it. */
function mixed(from: string, to: string, share: number): string {
	const one = parseHex(from);
	const two = parseHex(to);
	if (!(one && two)) {
		return from;
	}
	const at = (key: "b" | "g" | "r") => one[key] + (two[key] - one[key]) * share;
	return toHexString({ a: 1, b: at("b"), g: at("g"), r: at("r") });
}

const EXTRA_COUNTS = [0, 1, 2, 2, 3] as const;
/** Each extra color, from the four of the look and another set of its scene. */
const EXTRAS: Readonly<
	Record<ThemeExtraKey, (own: ThemePalette, other: ThemePalette) => string>
> = {
	bar: (_own, other) => other.button,
	border: ({ button, card }) => mixed(card, button, 0.35),
	heading: (_own, other) => other.button,
	link: (_own, other) => other.button,
	quiet: ({ button, text }) => mixed(text, button, 0.5),
};

/** The colors with up to three of the extra ones, the same by day and night. */
export function withRandomExtras(
	colors: ColorSet,
	other: ColorSet,
	random: Random
): ColorSet {
	const count = pick(EXTRA_COUNTS, random) ?? 0;
	const keys = some(THEME_EXTRA_KEYS, count, random);
	const add = (time: keyof ColorSet): ThemePalette => ({
		...colors[time],
		...Object.fromEntries(
			keys.map((key) => [key, EXTRAS[key](colors[time], other[time])])
		),
	});
	return { day: add("day"), night: add("night") };
}

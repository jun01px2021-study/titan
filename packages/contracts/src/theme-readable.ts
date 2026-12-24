// Colours of a member's own theme that can be read (#1783). The designer page
// shows what would change while the member picks; the server applies the same
// rule on save, so no profile is ever hard to read.
//
// The page and the cards stay light by day and dark by night: names, states
// and roles on a profile have colours of their own, made for one or the other.
// Text and button then stand out from the page and from a card by 4.5 to 1
// (WCAG AA). So do the colours a member may set on top (#1835), but for the
// bar, which needs 3 to 1 like any drawn shape, and the border, which only
// decorates. A colour that already works is never touched. Where a page or a
// card lets the scene through, they stand out from the lightest and the darkest
// it can become (groundsOf).
import {
	THEME_COLOUR_KEYS,
	type ThemeColourKey,
	type ThemeLook,
	type ThemePalette,
} from "./theme-look";
import type { CardStyle, ThemeCards } from "./theme-parts";
import { relativeLuminance } from "./title-colour";

export const READABLE_CONTRAST = 4.5;
/** For what is drawn, not written: a progress bar. */
export const VISIBLE_CONTRAST = 3;

export type ThemeTime = "day" | "night";

const BLACK = "#000000";
const WHITE = "#ffffff";
/** Per time of day: the ink, the paper, and how far a ground is from the ink. */
const TIMES = {
	day: { ground: 15, ink: BLACK, paper: WHITE },
	night: { ground: 13, ink: WHITE, paper: BLACK },
} as const;
/** How finely a colour is moved: one twentieth of the way at a time. */
const STEPS = 20;
/** Quiet text starts this far from the text colour toward the page. */
const QUIET_STEPS = 7;

const channels = (hex: string): [number, number, number] => [
	Number.parseInt(hex.slice(1, 3), 16),
	Number.parseInt(hex.slice(3, 5), 16),
	Number.parseInt(hex.slice(5, 7), 16),
];

/** WCAG contrast of two "#rrggbb" colours, 1 to 21. */
export function contrastOf(a: string, b: string): number {
	const one = relativeLuminance(channels(a)) + 0.05;
	const two = relativeLuminance(channels(b)) + 0.05;
	return one > two ? one / two : two / one;
}

/** `from` moved `step` twentieths of the way to `to`. */
function mix(from: string, to: string, step: number): string {
	const end = channels(to);
	const mixed = channels(from).map((channel, i) =>
		Math.round(channel + (((end[i] ?? 0) - channel) * step) / STEPS)
	);
	return `#${mixed.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

/** `colour` moved toward `goal` just as far as it takes to pass. */
function moved(
	colour: string,
	goal: string,
	passes: (next: string) => boolean
): string {
	for (let step = 0; step < STEPS; step += 1) {
		const next = mix(colour, goal, step);
		if (passes(next)) {
			return next;
		}
	}
	return goal;
}

const standsOut =
	(contrast: number, grounds: readonly string[]) =>
	(colour: string): boolean =>
		grounds.every((ground) => contrastOf(colour, ground) >= contrast);
const readsOn = (...grounds: string[]) => standsOut(READABLE_CONTRAST, grounds);

/**
 * The darkest and the lightest a scene is behind a see-through page: the sheet
 * filters it into this range (`--sheet-filter` in flair-theme-parts.css).
 */
const BEHIND = {
	day: ["#999999", WHITE],
	night: [BLACK, "#737373"],
} as const;
/** How far the drawing of a card style goes toward the ink, in twentieths. */
const TEXTURE: Readonly<Record<CardStyle, number>> = {
	glass: 1,
	metal: 2,
	outline: 0,
	paper: 1,
	solid: 0,
};

/** Every colour that text can lie on: the page, a card and what shows through. */
export function groundsOf(
	{ card, page }: Pick<ThemePalette, "card" | "page">,
	time: ThemeTime,
	cards?: ThemeCards
): string[] {
	if (!cards) {
		return [page, card];
	}
	const { ink } = TIMES[time];
	const pages = [
		page,
		...(cards.page < 100
			? BEHIND[time].map((far) => mix(far, page, (cards.page / 100) * STEPS))
			: []),
	];
	const laid = pages.map((under) =>
		mix(under, card, (cards.alpha / 100) * STEPS)
	);
	return [
		...new Set([
			...pages,
			card,
			...laid,
			...laid.map((next) => mix(next, ink, TEXTURE[cards.style])),
		]),
	];
}

/** Black or white, whichever reads better on `ground`. */
export const inkOn = (ground: string): string =>
	contrastOf(WHITE, ground) >= contrastOf(BLACK, ground) ? WHITE : BLACK;

/** The lightest and the darkest ground of the site a name is written on. */
const SITE_GROUNDS = {
	day: [WHITE, "#ececec"],
	night: [BLACK, "#2b303b"],
} as const;

/** The colours of a name style, each one corrected where it is hard to read. */
export const readableStops = (
	stops: readonly string[],
	time: ThemeTime
): string[] =>
	stops.map((stop) =>
		moved(stop, TIMES[time].ink, readsOn(...SITE_GROUNDS[time]))
	);

export interface ReadablePalette {
	/** The colours that had to change, for the hint. */
	fixed: ThemeColourKey[];
	palette: ThemePalette;
}

/** `palette` with every colour that is hard to read corrected. */
export function readablePalette(
	palette: ThemePalette,
	time: ThemeTime,
	cards?: ThemeCards
): ReadablePalette {
	const { ground, ink, paper } = TIMES[time];
	const isGround = (next: string) => contrastOf(next, ink) >= ground;
	const page = moved(palette.page, paper, isGround);
	const card = moved(palette.card, paper, isGround);
	const grounds = groundsOf({ card, page }, time, cards);
	const reads = readsOn(...grounds);
	const out: ThemePalette = {
		button: moved(palette.button, ink, reads),
		card,
		page,
		text: moved(palette.text, ink, reads),
	};
	for (const key of ["heading", "quiet", "link"] as const) {
		const colour = palette[key];
		if (colour) {
			out[key] = moved(colour, ink, reads);
		}
	}
	if (palette.bar) {
		out.bar = moved(palette.bar, ink, standsOut(VISIBLE_CONTRAST, grounds));
	}
	if (palette.border) {
		out.border = palette.border;
	}
	return {
		fixed: THEME_COLOUR_KEYS.filter((key) => out[key] !== palette[key]),
		palette: out,
	};
}

export interface ThemeFixes {
	day: ThemeColourKey[];
	night: ThemeColourKey[];
}

/** A look with both sets of colours corrected, and what changed in each. */
export function readableLook(look: ThemeLook): {
	fixes: ThemeFixes;
	look: ThemeLook;
} {
	const day = readablePalette(look.day, "day", look.cards);
	const night = readablePalette(look.night, "night", look.cards);
	return {
		fixes: { day: day.fixed, night: night.fixed },
		look: { ...look, day: day.palette, night: night.palette },
	};
}

/** Every colour a profile is drawn in, worked out from the ones picked. */
export interface ThemeColours extends ThemePalette {
	/** Text on the button colour. */
	onButton: string;
	/** Dates, counts and other quiet text. */
	quiet: string;
	/** A chip or a field on a card, and one that is hovered or picked. */
	soft: string;
	strong: string;
}

/** The card moved a little toward the text, as far as the text still reads. */
function surface(palette: ThemePalette, most: number): string {
	const { button, card, text } = palette;
	const { heading = text, link = button } = palette;
	for (let step = most; step > 0; step -= 1) {
		const next = mix(card, text, step);
		if ([text, button, heading, link].every(readsOn(next))) {
			return next;
		}
	}
	return card;
}

/**
 * The colours of a readable palette (readablePalette). `grounds` are what its
 * text lies on besides the page and a card (groundsOf).
 */
export function themeColours(
	palette: ThemePalette,
	grounds: readonly string[] = []
): ThemeColours {
	const { button, card, page, text } = palette;
	const soft = surface(palette, 1);
	const strong = surface(palette, 2);
	const reads = readsOn(page, card, soft, strong, ...grounds);
	if (palette.quiet) {
		const quiet = moved(palette.quiet, text, reads);
		return { ...palette, onButton: inkOn(button), quiet, soft, strong };
	}
	let quiet = text;
	for (let step = QUIET_STEPS; step > 0 && quiet === text; step -= 1) {
		const next = mix(text, page, step);
		quiet = reads(next) ? next : text;
	}
	return { ...palette, onButton: inkOn(button), quiet, soft, strong };
}

/** The website's own colours for a state, by day and by night. */
const STATES = {
	day: { destructive: "#a00000", success: "#006027", warning: "#794600" },
	night: { destructive: "#ff9c98", success: "#5cd07c", warning: "#f4c352" },
} as const;
/** A state is also written on a tint of itself, which takes some away. */
const STATE_CONTRAST = 5.6;
/** The strongest tint of the text the website lays under text: a tenth. */
const TINT_STEPS = 2;

export interface SiteColours extends ThemeColours {
	destructive: string;
	success: string;
	warning: string;
}

/**
 * The colours of a design worn on the whole website (#1947). Every page is
 * drawn in them, so text also reads on the tints it is laid on there, and the
 * states keep their hue and only move as far as they need to be read. `sheet`
 * is how solid the page is over the scene, in percent.
 */
export function siteColours(
	picked: ThemePalette,
	time: ThemeTime,
	sheet: number
): SiteColours {
	const { ink } = TIMES[time];
	const cards: ThemeCards = {
		alpha: 100,
		blur: 0,
		border: 0,
		corners: 0,
		page: sheet,
		shadow: 0,
		style: "solid",
	};
	const { palette } = readablePalette(picked, time, cards);
	const plain = groundsOf(palette, time, cards);
	const grounds = [
		...plain,
		...plain.map((ground) => mix(ground, ink, TINT_STEPS)),
	];
	const reads = readsOn(...grounds);
	for (const key of ["text", "button", "heading", "quiet", "link"] as const) {
		const colour = palette[key];
		if (colour) {
			palette[key] = moved(colour, ink, reads);
		}
	}
	const colours = themeColours(palette, grounds);
	const states = standsOut(STATE_CONTRAST, [...plain, colours.strong]);
	const { destructive, success, warning } = STATES[time];
	return {
		...colours,
		destructive: moved(destructive, ink, states),
		success: moved(success, ink, states),
		warning: moved(warning, ink, states),
	};
}

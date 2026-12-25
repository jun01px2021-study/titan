// What a banner looks like, worked out from the guild alone: the pattern
// (from the id unless one is stored) and the paints (from the colour).

import { guildLevel, levelLooks } from "@hype/contracts/guilds-rules";

import {
	BANNER_PATTERNS,
	type BannerPattern,
	type BannerTrim,
	type GuildFlag,
} from "../types";

/** The cloth on its own grid: 56 wide, 84 tall, a swallowtail cut at the foot. */
export const CLOTH = "M0 0H56V84L28 72L0 84Z";

/** The gold trim: the cloth's foot and the rod. */
export const GOLD = "#f2c14e";

/** The second tone of the field: a shape, or a line `stroke` wide. */
export const PATTERN_ART: Record<
	BannerPattern,
	{ d: string; stroke?: number } | null
> = {
	border: { d: "M4.5 4.5H51.5V77.2L28 67.1L4.5 77.2Z", stroke: 3.6 },
	chevron: { d: "M0 64L28 48L56 64V75L28 59L0 75Z" },
	plain: null,
	quarter: { d: "M0 0H28V36H0ZM28 36H56V84H28Z" },
	saltire: { d: "M0 0L56 72M56 0L0 72", stroke: 9 },
	split: { d: "M28 0H56V84H28Z" },
	stripes: { d: "M11.2 0H22.4V84H11.2ZM33.6 0H44.8V84H33.6Z" },
};

/** A stable number from a string, the same on server and browser. */
export function hashText(text: string): number {
	let hash = 7;
	for (let i = 0; i < text.length; i += 1) {
		hash = (hash * 31 + text.charCodeAt(i)) % 2_147_483_647;
	}
	return hash;
}

/** The stored pattern, else one of the five base patterns picked by the id. */
export const bannerPattern = (
	flag: Pick<GuildFlag, "id" | "pattern">
): BannerPattern =>
	flag.pattern ??
	BANNER_PATTERNS[hashText(flag.id) % BANNER_PATTERNS.length] ??
	"plain";

const looksOf = (flag: Pick<GuildFlag, "guildXp">) =>
	levelLooks(guildLevel(flag.guildXp ?? 0).level);

/** The banner's trim: the one given, else the one the guild's level has. */
export const bannerTrim = (
	flag: Pick<GuildFlag, "guildXp" | "trim">
): BannerTrim => flag.trim ?? looksOf(flag).trim;

/** How the tag is drawn at the guild's level; null is the plain plate. */
export const tagLook = (flag: Pick<GuildFlag, "guildXp">) =>
	looksOf(flag).tagStyle;

type Rgb = [number, number, number];
const HEX_RE = /^#?([0-9a-f]{6})$/i;
const FALLBACK: Rgb = [100, 116, 139];

export function parseHex(hex: string): Rgb {
	const match = HEX_RE.exec(hex.trim());
	if (!match?.[1]) {
		return FALLBACK;
	}
	const [, hexDigits] = match;
	const channel = (start: number) =>
		Number.parseInt(hexDigits.slice(start, start + 2), 16);
	return [channel(0), channel(2), channel(4)];
}

const toHex = (rgb: Rgb): string =>
	`#${rgb.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("")}`;

/** `amount` of `to` mixed into `from` (0 keeps `from`, 1 gives `to`). */
export const mix = (from: Rgb, to: Rgb, amount: number): Rgb => [
	from[0] + (to[0] - from[0]) * amount,
	from[1] + (to[1] - from[1]) * amount,
	from[2] + (to[2] - from[2]) * amount,
];

const linear = (c: number): number => {
	const s = c / 255;
	return s <= 0.039_28 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};

/** WCAG relative luminance, 0 (black) to 1 (white). */
export const luminance = ([r, g, b]: Rgb): number =>
	0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);

/** WCAG contrast ratio of two colours, 1 to 21. */
export function contrast(a: Rgb, b: Rgb): number {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];
/** Below this, white on the field is too faint even with an outline (yellow). */
const MIN_WHITE_CONTRAST = 2;

export interface BannerPaints {
	/** True when the emblem is the dark one. */
	darkInk: boolean;
	/** Outline and inner lines of the emblem, and the cloth's edge. */
	deep: string;
	/** The cloth: the guild colour as stored. */
	field: string;
	/** The emblem: white, or near black on a field too light for white. */
	ink: string;
	/** Inner lines of the emblem (eye sockets, the sword's groove). */
	line: string;
	/** Second tone of the pattern. */
	shade: string;
}

/**
 * The paints of a banner. Heraldry's rule, kept simple: a light charge on a
 * dark field, a dark charge on a light field. White gets an outline in a deep
 * tone of the field so it holds on mid colours (orange, green, teal).
 */
export function bannerPaints(color: string): BannerPaints {
	const field = parseHex(color);
	const darkInk = contrast(WHITE, field) < MIN_WHITE_CONTRAST;
	const deep = mix(field, BLACK, 0.62);
	return {
		darkInk,
		deep: toHex(deep),
		field: toHex(field),
		ink: darkInk ? toHex(mix(field, BLACK, 0.8)) : "#ffffff",
		line: darkInk ? toHex(field) : toHex(mix(field, BLACK, 0.5)),
		shade: toHex(mix(field, BLACK, darkInk ? 0.2 : 0.26)),
	};
}

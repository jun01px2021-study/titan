// How the cards of a member's own profile theme (#1835) look, what moves on
// the page and how the top of the profile is laid out. Every page that draws a
// player reads this file; the names for the designer are in the designer.

export const CARD_STYLES = [
	"solid",
	"glass",
	"paper",
	"metal",
	"outline",
] as const;
export type CardStyle = (typeof CARD_STYLES)[number];

/** The cards on a profile, and the page they lie on. */
export interface ThemeCards {
	/** How solid a card is, in percent; 0 is clear. */
	alpha: number;
	/** Blur of the scene behind a page that lets it through, in pixels. */
	blur: number;
	/** Thickness of the border, in pixels. */
	border: number;
	/** How round the corners are, in pixels. */
	corners: number;
	/** How solid the page under the cards is, in percent. */
	page: number;
	/** Strength of the shadow, in percent. */
	shadow: number;
	style: CardStyle;
}
export type CardAmount = Exclude<keyof ThemeCards, "style">;

/**
 * Least and most. The page stays solid enough for text on any scene; the
 * colours are corrected for what shines through (./theme-readable).
 */
export const THEME_CARD_LIMITS = {
	alpha: [0, 100],
	blur: [0, 24],
	border: [0, 4],
	corners: [0, 32],
	page: [30, 100],
	shadow: [0, 100],
} as const satisfies Record<CardAmount, readonly [number, number]>;
export const CARD_AMOUNTS = Object.keys(THEME_CARD_LIMITS) as CardAmount[];

export const THEME_MOVES = {
	/** A button under the pointer. */
	button: ["lift", "grow", "glow", "shine", "press"],
	/** A card under the pointer. */
	card: ["lift", "grow", "glow", "tilt", "shine", "edge"],
	/** The profile, when it opens. */
	entrance: [
		"fade",
		"rise",
		"drop",
		"slide",
		"zoom",
		"unfold",
		"swing",
		"focus",
	],
} as const;
export type ThemeMovePart = keyof typeof THEME_MOVES;
/** A part left out does not move. */
export type ThemeMoves = {
	[Part in ThemeMovePart]?: (typeof THEME_MOVES)[Part][number];
};

export const THEME_LAYOUTS = {
	banner: ["none", "slim", "tall", "full"],
	place: ["center", "right"],
	shape: ["rounded", "square", "hexagon", "octagon", "diamond", "shield"],
} as const;
export type ThemeLayoutPart = keyof typeof THEME_LAYOUTS;
/** A part left out is as on every profile. */
export type ThemeLayout = {
	[Part in ThemeLayoutPart]?: (typeof THEME_LAYOUTS)[Part][number];
};

type Raw = Record<string, unknown>;

/** Stored cards cleaned to what can be drawn, or undefined. */
export function cleanCards(raw: unknown): ThemeCards | undefined {
	const sent = (raw ?? {}) as Raw;
	const style = CARD_STYLES.find((one) => one === sent.style);
	const whole = CARD_AMOUNTS.every((key) => {
		const [min, max] = THEME_CARD_LIMITS[key];
		const amount = sent[key] as number;
		return Number.isInteger(amount) && amount >= min && amount <= max;
	});
	if (!(style && whole)) {
		return;
	}
	const { alpha, blur, border, corners, page, shadow } = sent as Raw &
		Record<CardAmount, number>;
	return { alpha, blur, border, corners, page, shadow, style };
}

/** The known choices of `raw`, one for each part; undefined for none. */
function cleanChoices<Choices>(
	raw: unknown,
	lists: Readonly<Record<string, readonly string[]>>
): Choices | undefined {
	const sent = (raw ?? {}) as Raw;
	const known = Object.entries(lists).flatMap(([part, list]) => {
		const choice = list.find((one) => one === sent[part]);
		return choice ? [[part, choice]] : [];
	});
	return known.length > 0 ? (Object.fromEntries(known) as Choices) : undefined;
}
export const cleanMoves = (raw: unknown): ThemeMoves | undefined =>
	cleanChoices<ThemeMoves>(raw, THEME_MOVES);
export const cleanLayout = (raw: unknown): ThemeLayout | undefined =>
	cleanChoices<ThemeLayout>(raw, THEME_LAYOUTS);

// Small blocks several cards are built from: one-line text, figure tiles,
// progress bars, pictures and the place of a ranked row.
import { type CardCurrency, ICON_WIDTH, withIcon } from "./currency";
import { CONTENT_WIDTH, label } from "./frame";
import { type CardNode, type Child, h, img, type Style } from "./h";
import { COLORS, FONT } from "./theme";

/**
 * Line height of a player's or guild's name. The fallback font of Cyrillic and
 * Greek is taller than the brand's: below 1.37 the box cuts off the tails of
 * letters like "у" and "ф".
 */
export const NAME_LINE = 1.4;

/** Text that keeps to one line and ends in "..." when the column is too narrow. */
export function oneLine(text: string, style: Style = {}): CardNode {
	return h(
		{
			overflow: "hidden",
			textOverflow: "ellipsis",
			whiteSpace: "nowrap",
			...style,
		},
		text
	);
}

/** A card's name on the left, a short fact on the right. 62 px with the gap above it. */
export function titleLine(title: string, right: string | null): CardNode {
	return h(
		{
			alignItems: "flex-end",
			height: 40,
			justifyContent: "space-between",
			marginTop: 22,
		},
		oneLine(title, {
			color: COLORS.foreground,
			fontFamily: FONT.display,
			fontSize: 30,
			fontWeight: 800,
			letterSpacing: 0.5,
			maxWidth: 500,
			textTransform: "uppercase",
		}),
		right ? label(right, { color: COLORS.brand, paddingBottom: 6 }) : null
	);
}

export const TILE_HEIGHT = 82;
const TILE_GAP = 12;
const TILE_PAD = 16;
const TILE_FONT = 24;
/** Equal tiles shrink their figures to this; after that a long one's tile grows. */
const TILE_FONT_EQUAL = 14;
/** Room a tile needs beside its figure: the padding, and 2 px for rounding. */
const TILE_EDGE = TILE_PAD * 2 + 2;

const THIN = /[.,: ]/;
const WIDE = /[%A-Zmw]/;
/** How wide the display font draws 0 to 9, in font sizes, rounded up. */
const DIGITS = [0.76, 0.44, 0.63, 0.67, 0.71, 0.68, 0.71, 0.62, 0.68, 0.71];

function charWidth(ch: string): number {
	if (THIN.test(ch)) {
		return 0.25;
	}
	return DIGITS[Number(ch)] ?? (WIDE.test(ch) ? 1.12 : 0.76);
}

/** A figure and the name over it. */
export interface Figure {
	/** The figure is an amount of this currency: its icon goes before it. */
	currency?: CardCurrency;
	label: string;
	value: string;
}

/** How wide a figure and its icon are at most, in font sizes. */
const figureWidth = ({ currency, value }: Figure) =>
	[...value].reduce((sum, ch) => sum + charWidth(ch), 0) +
	(currency ? ICON_WIDTH : 0);

/**
 * The largest size at which every figure of the row fits an equal tile, down
 * to TILE_FONT_EQUAL. It gets smaller only when the whole row has no room.
 */
function tileFont(items: Figure[]): number {
	const room = CONTENT_WIDTH - TILE_GAP * (items.length - 1);
	const widths = items.map(figureWidth);
	const total = widths.reduce((sum, width) => sum + width, 1);
	const equal = (room / items.length - TILE_EDGE) / Math.max(...widths, 1);
	const all = (room - TILE_EDGE * items.length) / total;
	const wanted = Math.min(TILE_FONT, Math.max(TILE_FONT_EQUAL, equal));
	return Math.floor(Math.min(wanted, all));
}

/**
 * Figures with their names over them, side by side over the whole width. The
 * tiles are equal; one with a very long figure takes the room it needs, and the
 * others share the rest equally, so a figure is never cut.
 */
export function tiles(items: Figure[]): CardNode {
	const fontSize = tileFont(items);
	return h({ gap: TILE_GAP }, ...items.map((t) => tile(t, fontSize)));
}

function tile(figure: Figure, fontSize: number) {
	const { currency, label: name, value } = figure;
	return h(
		{
			backgroundColor: COLORS.secondary,
			borderRadius: 16,
			boxSizing: "border-box",
			flexBasis: 0,
			flexDirection: "column",
			flexGrow: 1,
			gap: 6,
			height: TILE_HEIGHT,
			minWidth: Math.ceil(figureWidth(figure) * fontSize) + TILE_EDGE,
			padding: `14px ${TILE_PAD}px`,
		},
		label(name, { fontSize: 12 }),
		withIcon(
			currency,
			fontSize,
			oneLine(value, {
				color: COLORS.foreground,
				fontFamily: FONT.display,
				fontSize,
				fontWeight: 800,
				lineHeight: `${TILE_FONT * 1.2}px`,
			})
		)
	);
}

/** A progress bar over the whole row. `share` is 0 to 1. */
export function bar(share: number, height = 10): CardNode {
	const part = Math.min(1, Math.max(0, Number.isFinite(share) ? share : 0));
	return h(
		{
			backgroundColor: COLORS.secondary,
			borderRadius: 999,
			flexShrink: 0,
			height,
			overflow: "hidden",
			width: "100%",
		},
		h({
			backgroundColor: COLORS.brand,
			borderRadius: 999,
			height,
			width: `${Math.round(part * 1000) / 10}%`,
		})
	);
}

/** A picture, or the first letter of the name on a tile when there is none. */
export function picture(
	src: string | null,
	name: string,
	size: number,
	fit: "contain" | "cover" = "cover"
): CardNode {
	const borderRadius = Math.round(size * 0.19);
	if (src) {
		return img(src, size, size, { borderRadius, objectFit: fit });
	}
	return h(
		{
			alignItems: "center",
			backgroundColor: COLORS.secondary,
			border: `1px solid ${COLORS.border}`,
			borderRadius,
			color: COLORS.brand,
			flexShrink: 0,
			fontFamily: FONT.display,
			fontSize: Math.round(size * 0.45),
			fontWeight: 800,
			height: size,
			justifyContent: "center",
			width: size,
		},
		[...name][0]?.toUpperCase() ?? "?"
	);
}

/** A column of fixed width, its text on the right. */
export const column = (width: number, ...children: Child[]) =>
	h({ flexShrink: 0, justifyContent: "flex-end", width }, ...children);

/** Gold, silver and bronze for the first three places, muted after. */
function rankColor(rank: number): string {
	if (rank === 1) {
		return COLORS.gold;
	}
	if (rank === 2) {
		return COLORS.silver;
	}
	return rank === 3 ? COLORS.bronze : COLORS.mutedForeground;
}

/** "#12" in the colour of its place. */
export const rankCell = (rank: number, width: number) =>
	h(
		{
			color: rankColor(rank),
			flexShrink: 0,
			fontFamily: FONT.display,
			fontSize: 18,
			fontWeight: 800,
			width,
		},
		`#${rank}`
	);

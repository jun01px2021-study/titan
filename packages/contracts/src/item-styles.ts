// Item styles (#1678), like the styles of a TF2 cosmetic: the owner of one
// copy picks how it looks, for free, and can change it back at any time.
//
// Every style is a choice of two, and the first one is how the item always
// looked. A copy stores only the ids of the second choices its owner picked
// (`InventoryItem.styles`), so an empty or missing list is the default look.
//
//   level   "Level hidden" or "Show level": the owner's real level in the role
//           or medal the item stands for (`styleLevelSource`). It is read live,
//           never stored, and is never the random level of the copy (#851) nor
//           a level added up over roles (#265).
//   still   "Moving colours" or "Still colours": a title with a gradient, or
//           with a gradient paint, shows its one plain colour.
//   quiet   "Full effect" or "No effect": an Unusual title without its effect.
//
// A style is offered only when the copy has what it changes: no real level, no
// gradient or no effect means no choice (`offeredStyles`).
//
// Pure data and functions: web, native, the server and the game contract
// import this file.
import { namedOr } from "./item-tags";

/** The style ids, in the order the picker lists them. */
export const ITEM_STYLES = ["level", "still", "quiet"] as const;
export type ItemStyle = (typeof ITEM_STYLES)[number];

export interface ItemStyleDef {
	/** What the choice is about: "Level". */
	label: string;
	/** The look without the style, the default: "Level hidden". */
	off: string;
	/** The look with it: "Show level". */
	on: string;
}

export const ITEM_STYLE_DEFS: Record<ItemStyle, ItemStyleDef> = {
	level: { label: "Level", off: "Level hidden", on: "Show level" },
	quiet: { label: "Effect", off: "Full effect", on: "No effect" },
	still: { label: "Colours", off: "Moving colours", on: "Still colours" },
};

export const isItemStyle = (id: unknown): id is ItemStyle =>
	(ITEM_STYLES as readonly unknown[]).includes(id);

/** The known styles of a stored list, in the picker's order, each once. */
export const itemStylesOf = (
	stored: readonly unknown[] | null | undefined
): ItemStyle[] => ITEM_STYLES.filter((id) => stored?.includes(id));

/** The levels a title or medal can stand for. */
export const STYLE_LEVEL_SOURCES = [
	"admin",
	"contributor",
	"donor",
	"hero",
	"youtube",
	"twitch",
	"career",
	"season",
	"items",
	"cards",
] as const;
export type StyleLevelSource = (typeof STYLE_LEVEL_SOURCES)[number];

const TITLE_SOURCES: readonly [RegExp, StyleLevelSource][] = [
	[/^role\.(?:admin|mod|rank\.[a-z]+)$/, "admin"],
	[/^contributor(?:\.\d+)?$/, "contributor"],
	[/^donor\.\d+$/, "donor"],
	[/^hero$/, "hero"],
	[/^youtube$/, "youtube"],
	[/^twitch$/, "twitch"],
];

/** Medals by the start of their id; season results and years have no level. */
const MEDAL_SOURCES: readonly [RegExp, StyleLevelSource][] = [
	[/^medal:(?:career|prestige)-/, "career"],
	[/^medal:season-(?!end-|rank-)/, "season"],
	[/^medal:collector-items-/, "items"],
	[/^medal:collector-cards-/, "cards"],
	[/^medal:contributor-/, "contributor"],
	[/^medal:donor-/, "donor"],
];

const sourceIn = (
	list: readonly [RegExp, StyleLevelSource][],
	value: string | null | undefined
): StyleLevelSource | null => {
	const text = (value ?? "").trim();
	return list.find(([pattern]) => pattern.test(text))?.[1] ?? null;
};

/**
 * Which of the owner's levels the item stands for, or null for an item with
 * no real level behind it: a shop title, Titan+, a title of the day.
 * `function` is only read as a medal's id ("medal:donor-3").
 */
export const styleLevelSource = (item: {
	function?: string | null;
	titleKey?: string | null;
}): StyleLevelSource | null =>
	sourceIn(TITLE_SOURCES, item.titleKey) ??
	sourceIn(MEDAL_SOURCES, item.function);

/** What a copy has that a style can change. */
export interface StyleFacts {
	/** An Unusual effect. */
	effect: boolean;
	/** The owner's real level behind the item; null or 0 for none. */
	level: number | null;
	/** Moving colours, of the item or of its paint. */
	moving: boolean;
}

/** The styles a copy offers, in the picker's order. */
export function offeredStyles(facts: StyleFacts): ItemStyle[] {
	const has: Record<ItemStyle, boolean> = {
		level: (facts.level ?? 0) > 0,
		quiet: facts.effect,
		still: facts.moving,
	};
	return ITEM_STYLES.filter((id) => has[id]);
}

/** The styles of one copy as the API sends them. Absent when it offers none. */
export interface ItemStylesView {
	/**
	 * The owner's real level. To anyone but the owner it is only sent when the
	 * copy shows it.
	 */
	level: number | null;
	/** The styles the owner can pick; empty for everyone else. */
	offered: ItemStyle[];
	/** The styles on now, only ones that change something. */
	picked: ItemStyle[];
}

/** " Lv 5", or "" without a level: short, it goes over a head in game. */
export const levelSuffix = (level: number | null | undefined): string =>
	level && level > 0 ? ` Lv ${Math.trunc(level)}` : "";

/** The level a copy shows after its name, or null. */
export const shownStyleLevel = (
	styles: ItemStylesView | null | undefined
): number | null =>
	styles?.picked.includes("level") ? (styles.level ?? null) : null;

/**
 * An item's name with its level when the copy shows it: "Architect Lv 5". A
 * copy its owner named with a Naming Tag (#1358) shows that name, in quotes.
 */
export const styledName = (
	name: string,
	styles: ItemStylesView | null | undefined,
	customName?: string | null
): string =>
	namedOr(`${name}${levelSuffix(shownStyleLevel(styles))}`, customName);

/** What a style is set to, in words: "Show level" or "Level hidden". */
export const styleChoice = (style: ItemStyle, on: boolean): string =>
	on ? ITEM_STYLE_DEFS[style].on : ITEM_STYLE_DEFS[style].off;

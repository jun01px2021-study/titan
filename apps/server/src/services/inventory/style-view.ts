// What the styles of one copy (#1678) come to, for every surface that draws
// it: which ones it offers its owner, which are on, and the level it shows.
// Writing a style is in ./item-styles.ts, the levels are in ./style-levels.ts.
// Imports no other inventory module, so titles/equipped.ts reads it as well.
import {
	type ItemPaint,
	isPaintableItemType,
	paintColour,
	paintGradient,
} from "@hype/contracts/item-paint";
import {
	ITEM_STYLE_DEFS,
	type ItemStyle,
	type ItemStylesView,
	itemStylesOf,
	offeredStyles,
	type StyleFacts,
	styleLevelSource,
} from "@hype/contracts/item-styles";
import { isTitleItemType } from "@hype/contracts/player-titles";
import { titleGradientOf } from "@hype/contracts/title-gradient";
import { unusualView } from "@hype/contracts/unusual-effect-list";

import {
	readStyleLevels,
	type StyleLevels,
	type StyleLevelWant,
} from "./style-levels";

/** The part of an item definition its styles depend on. */
export interface StyledItem {
	function?: string | null;
	titleKey?: string | null;
	type?: string | null;
}

/** The part of a copy its styles are read from. */
export interface StyledCopy {
	paint?: ItemPaint | null;
	/** `InventoryItem.styles` as stored. */
	styles?: readonly string[] | null;
	unusual?: number | null;
}

/** Whether the copy's owner turned `style` on (it may change nothing now). */
export const hasStyle = (
	copy: Pick<StyledCopy, "styles"> | null | undefined,
	style: ItemStyle
): boolean => itemStylesOf(copy?.styles).includes(style);

/** Whether the copy's owner turned any style on. */
export const hasAnyStyle = (copy: Pick<StyledCopy, "styles">): boolean =>
	itemStylesOf(copy.styles).length > 0;

/** Whether a copy draws moving colours: of its paint, else a title's own. */
function movesColours(item: StyledItem, copy: StyledCopy): boolean {
	if (!isPaintableItemType(item.type)) {
		return false;
	}
	const { paint } = copy;
	if (paint?.key && paint.spec && paintColour(paint)) {
		return paintGradient(paint) !== null;
	}
	return (
		isTitleItemType(item.type) &&
		titleGradientOf({ gradient: item.function, key: item.titleKey }) !== null
	);
}

/** What a copy has that a style can change, with its owner's `level`. */
export const styleFactsOf = (
	item: StyledItem,
	copy: StyledCopy,
	level: number | null
): StyleFacts => ({
	effect: unusualView(copy.unusual) !== null,
	level,
	moving: movesColours(item, copy),
});

/**
 * The styles of one copy as the API sends them, null when there is nothing to
 * say. Only the owner (`own`) is told what they can pick and their level while
 * it is hidden; everyone else gets what the copy shows.
 */
export function stylesView(
	item: StyledItem,
	copy: StyledCopy,
	level: number | null,
	own: boolean
): ItemStylesView | null {
	const possible = offeredStyles(styleFactsOf(item, copy, level));
	const on = itemStylesOf(copy.styles);
	const picked = possible.filter((style) => on.includes(style));
	const offered = own ? possible : [];
	if (offered.length === 0 && picked.length === 0) {
		return null;
	}
	return {
		level: own || picked.includes("level") ? level : null,
		offered,
		picked,
	};
}

/** The styles of a copy as the game API lists them (`ItemStyleRow`). */
export const styleRows = (
	styles: ItemStylesView | null | undefined
): { choices: [string, string]; id: ItemStyle; on: boolean }[] =>
	(styles?.offered ?? []).map((id) => ({
		choices: [ITEM_STYLE_DEFS[id].off, ITEM_STYLE_DEFS[id].on],
		id,
		on: styles?.picked.includes(id) === true,
	}));

/**
 * The level to read for one copy: always for its owner, whose picker offers
 * it, and for anyone else only while the copy shows it.
 */
const levelWantOf = (
	item: StyledItem,
	copy: StyledCopy,
	ownerId: string,
	own: boolean
): StyleLevelWant[] => {
	const source = own || hasStyle(copy, "level") ? styleLevelSource(item) : null;
	return source ? [{ source, userId: ownerId }] : [];
};

/** The styles of `ownerId`'s copies, in order, as `own` or anyone sees them. */
export async function copyStyles(
	copies: readonly { copy: StyledCopy; item: StyledItem }[],
	ownerId: string,
	own: boolean
): Promise<(ItemStylesView | null)[]> {
	const levels: StyleLevels = await readStyleLevels(
		copies.flatMap(({ copy, item }) => levelWantOf(item, copy, ownerId, own))
	);
	return copies.map(({ copy, item }) =>
		stylesView(item, copy, levels(ownerId, styleLevelSource(item)), own)
	);
}

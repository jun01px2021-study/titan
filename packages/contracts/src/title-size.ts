// The size of a title above its owner's head (#1676). A Title Resizer used on
// an owned title sets the size of that one copy, in percent of the normal
// size; resizing again replaces it and the reset gives the normal size back.
// The size travels with the copy (`InventoryItem.titleSize`), like a Paint
// Can's paint (./item-paint).
//
// The limits keep a title clear of the player and the view (#1615): the game
// draws a title 7.5 units tall at 100%, standing on a line just above the
// head. At 150% its letters still end below the third person crosshair, and
// at 75% it still reads from across a room. The size only scales the title;
// it keeps following the player's own size (#1445), and the game plugin
// applies the same limits again (include/titan/overhead.inc).
//
// Pure data and functions: web, native, the server and the game contract
// import this file.
import { isTitleItemType } from "./player-titles";

/** The store item type of the Title Resizer. */
export const TITLE_RESIZER_TYPE = "Title Resizer";

/** The `function` of the Title Resizer item. */
export const TITLE_RESIZER_FUNCTION = "title-size";

/** Smallest and largest size of a title, in percent of the normal size. */
export const TITLE_SIZE_MIN = 75;
export const TITLE_SIZE_MAX = 150;
/** The size of a title nobody resized. */
export const TITLE_SIZE_NORMAL = 100;
/** Sizes are picked in steps of this many percent. */
export const TITLE_SIZE_STEP = 5;

/** The size of an inventory copy as the API sends it (`InventoryRow.titleSize`). */
export interface TitleSizeView {
	/** When it was resized, ISO 8601. */
	at: string;
	/** TITLE_SIZE_MIN to TITLE_SIZE_MAX, never TITLE_SIZE_NORMAL. */
	percent: number;
}

/**
 * A size a player may pick: a whole step between the limits. Null for anything
 * else, the normal size too: that is the reset, which costs nothing.
 */
export function parseTitleSize(value: unknown): number | null {
	if (typeof value !== "number" || !Number.isInteger(value)) {
		return null;
	}
	const inRange = value >= TITLE_SIZE_MIN && value <= TITLE_SIZE_MAX;
	return inRange && value % TITLE_SIZE_STEP === 0 && value !== TITLE_SIZE_NORMAL
		? value
		: null;
}

/**
 * The size a title is drawn at, whatever is stored: whole percent inside the
 * limits, the normal size when there is none.
 */
export function shownTitleSize(value: number | null | undefined): number {
	if (typeof value !== "number" || !Number.isFinite(value)) {
		return TITLE_SIZE_NORMAL;
	}
	return Math.min(TITLE_SIZE_MAX, Math.max(TITLE_SIZE_MIN, Math.round(value)));
}

/** The line a resized title shows: "Title Size: 125%". */
export const titleSizeLine = (percent: number): string =>
	`Title Size: ${shownTitleSize(percent)}%`;

/** Is this item a Title Resizer (the one-use tool)? */
export const isTitleResizer = (item: {
	function?: string | null;
	type?: string | null;
}): boolean =>
	(item.type ?? "").trim() === TITLE_RESIZER_TYPE &&
	(item.function ?? "").trim() === TITLE_RESIZER_FUNCTION;

/** Can a Title Resizer be used on an item of this type? Player titles only. */
export const isResizableItemType = (type: string | null | undefined): boolean =>
	isTitleItemType(type ?? "");

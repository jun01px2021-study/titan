// Shiny copies (#313): a rare mark on one copy of an item. It only changes how
// the copy looks: it has the same stats, price and rarity as any other. The
// server rolls it once, when the copy comes out of a drop or a chest
// (apps/server/src/services/inventory/shiny.ts), and it stays with the copy
// wherever it goes. No zod here: client bundles import this file.
import { shownName } from "./colour-codes";
import { consumableTypes } from "./consumable-kinds";
import { PET_ITEM_TYPES } from "./pets";

/** One dropped or unboxed copy in this many is Shiny. */
export const SHINY_ONE_IN = 500;

export const SHINY_LABEL = "Shiny";

/** "1 in 500", as the chest odds and the docs say it. */
export const SHINY_ODDS_TEXT = `1 in ${SHINY_ONE_IN}`;

/**
 * Types that never roll: what is used up, opened or handed in, so its copies
 * are only counted (food, tokens, tools, chests, sets), and what already has a
 * look of its own per copy (pets and bounty heads).
 */
const NEVER_SHINY: ReadonlySet<string> = new Set<string>([
	...consumableTypes(),
	...PET_ITEM_TYPES,
	"Battle Pass",
	"Blueprint",
	"Bounty Head",
	"Chemistry Set",
	"Chest",
	"Event Coin",
	"Medal",
	"Miscellaneous",
	"Trash",
]);

/** Whether a copy of this stored item type can come out Shiny. */
export const canBeShiny = (type: string | null | undefined): boolean =>
	Boolean(type) && !NEVER_SHINY.has(type ?? "");

/** "Shiny Champion" for a Shiny copy, `name` as it is for any other. */
export const shinyName = (
	shiny: boolean | null | undefined,
	name: string
): string => (shiny ? `${SHINY_LABEL} ${name}` : name);

/** The name to draw for one copy: `shownName`, with "Shiny" before it. */
export const shownCopyName = (item: {
	colouredName?: string;
	name: string;
	shiny?: boolean | null;
}): string => shinyName(item.shiny, shownName(item));

/** The Shiny filter of an inventory or market list: only them, or none. */
export const SHINY_FILTERS = ["only", "none"] as const;
export type ShinyFilter = (typeof SHINY_FILTERS)[number];

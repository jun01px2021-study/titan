// The level medal worn on the character (#204). Every level tier has its own
// medal in the medal collection (career grades and prestige stars), which the
// player gets as a store item of type "Medal" (medal-items.ts, #769). One of
// them can be put in the Medal loadout slot; titan-cosmetics/medal.sp then
// puts one of TF2's own all-class medals on the player in game, a different
// one for each tier (titan-cosmetics/medal_data.sp).
//
// Other medals (seasons, collection, rebirth) have no model, so they do not fit
// that slot. Every medal fits the Badge slot instead (#769), which shows its
// name where a badge's name shows.
//
// Pure data and functions: web, native and the server import this file.

/** The worn medal's loadout slot. */
export const WORN_MEDAL_SLOT_ID = 86;

/** The slot's key in the game's loadout (game-contract LOADOUT_SLOTS). */
export const WORN_MEDAL_SLOT_KEY = "medal";

/** The Badge slot, which takes every medal beside the badges (#769). */
export const BADGE_SLOT_ID = 10;

/** The slot's name, on the site and in game. */
export const WORN_MEDAL_SLOT_LABEL = "Medal";

/**
 * The item `function` of a level medal: `medal:career-<grade>-<numeral>` or
 * `medal:prestige-<metal>-<stars>`.
 */
export const WORN_MEDAL_FUNCTION =
	/^medal:(?:career-[0-5]-[1-8]|prestige-[0-4]-[1-5])$/u;

/** Whether an item with this `function` is a level medal, which can be worn. */
export const isWornMedal = (fn: string | null | undefined): boolean =>
	WORN_MEDAL_FUNCTION.test(fn ?? "");

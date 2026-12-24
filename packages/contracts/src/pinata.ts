// What a Piñata gives (#1770). It is sold for credits, so nothing about it is
// left to chance: every Piñata holds the same pieces, the shop shows the total
// before the purchase, and who grabs how many is decided by playing. Pieces
// nobody picks up go to the player who hung it, so the total is never more or
// less. The numbers of the pieces are also in the plugin
// (titan-supply/globals.sp, titan-consumables/pinata.sp): change both together,
// a test compares them.

export const PINATA_FUNCTION = "Item_Pinata";

/** Gem pieces, one gem each. */
export const PINATA_GEMS = 8;
/** Gold bars: for show, they pay nothing. */
export const PINATA_GOLD = 3;
/** XP badges, and the XP of each: no boost raises it. */
export const PINATA_BADGES = 6;
export const PINATA_BADGE_XP = 200;
export const PINATA_XP = PINATA_BADGES * PINATA_BADGE_XP;

/** It bursts by itself this long after it was hung. */
export const PINATA_LIFETIME_SECONDS = 120;
/** Its pieces lie on the floor this long. */
export const PINATA_PICKUP_SECONDS = 30;
/**
 * Least time between two Piñatas on one server: the pieces of the one before
 * are gone by then, so a pickup always belongs to the newest one.
 */
export const PINATA_GAP_SECONDS = 160;
/** What nobody picked up is paid out this long after it was hung. */
export const PINATA_SETTLE_SECONDS = 600;

const xp = PINATA_XP.toLocaleString("en-US");

/** The total as the game's chat says it. */
export const PINATA_TOTAL_TEXT = `${PINATA_GEMS} gems and ${xp} XP`;

/** The item's text in the shop and the inventory. */
export const PINATA_TEXT = `Puts up a piñata. When it breaks, it always spills the same total: ${PINATA_GEMS} gems, ${xp} XP (${PINATA_BADGES} badges of ${PINATA_BADGE_XP} XP) and ${PINATA_GOLD} gold bars for show. Anyone nearby can grab them. Gems and badges nobody picks up go to you, so the total is never more or less. Not usable in MvM, Attack on Teufort or Dodgeball.`;

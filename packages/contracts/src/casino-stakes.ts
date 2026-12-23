/**
 * Stakes of items and credits in the games of chance (#1770): the website's
 * Coinflips and Super Jackpot, and the jackpot, duels and Towers in game.
 * Closed while these games change to Lucky Coins: no new stake is taken,
 * games already open finish or return their stakes. Zod-free, for client
 * bundles.
 */
export const VALUE_STAKES_OPEN: boolean = false;

/** Error code of a refused stake, on the website and in game. */
export const STAKES_CLOSED = "STAKES_CLOSED";

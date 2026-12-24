// Comeback codes (#538): promo codes only a returning player can redeem.
// Zod-free: the staff form reads the limits too.

/** The shortest break staff can ask for, in days. */
export const COMEBACK_MIN_DAYS = 30;
/** The longest break staff can ask for, in days. */
export const COMEBACK_MAX_DAYS = 3650;
/** How long after their first game back a player can still redeem one. */
export const COMEBACK_RETURN_DAYS = 14;

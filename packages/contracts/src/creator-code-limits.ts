// Limits of creator codes (#538). Zod-free: the forms read them too.

/** The most a creator gets of one sale, in percent. Staff set the number. */
export const CREATOR_CODE_MAX_PERCENT = 10;
/** The most credits (cents) one code can pay its creator in a month. */
export const CREATOR_CODE_MAX_MONTH_CENTS = 100_000;
export const CREATOR_CODE_MIN_LENGTH = 3;
export const CREATOR_CODE_MAX_LENGTH = 24;
/** Letters, digits, dash and underscore. */
export const CREATOR_CODE_RE = /^[A-Za-z0-9_-]{3,24}$/;

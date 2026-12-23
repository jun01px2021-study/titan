// Values, limits and points of trade ratings (#1695). Import free: the score
// chip sits beside players on many pages (./trade-reputation.ts has the shapes).
export const TRADE_RATING_VALUES = ["positive", "neutral", "negative"] as const;
export type TradeRatingValue = (typeof TRADE_RATING_VALUES)[number];

export const TRADE_RATING = {
	/** Longest comment. */
	maxComment: 200,
	/** An account younger than this many days counts a quarter. */
	newAccountDays: 30,
	/** A trade can be rated for this many days after it finished. */
	windowDays: 30,
} as const;

/** Points of one full rating; an account that is new gives one. */
export const FULL_POINTS = 4;
export const NEW_ACCOUNT_POINTS = 1;

/** Most players one request of scores may name. */
export const REPUTATION_PLAYERS_MAX = 50;

/** The shown score of a sum of points. */
export const tradeScore = (points: number): number =>
	Math.trunc(points / FULL_POINTS) + 0;

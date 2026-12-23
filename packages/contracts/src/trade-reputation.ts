// Trade reputation (#1695): the rating each side of a finished trade may give
// the other once, and the score made of them.
//
// A rating counts for the score unless a newer one of the same player about
// the same player replaced it in the same month, or staff removed it. The
// ratings of a new account count a quarter. Points are whole quarters, so sums
// never carry fractions; `tradeScore` turns them into the shown number
// (./trade-reputation-limits.ts, which has no zod).
import { z } from "zod";

import { TRADE_RATING, TRADE_RATING_VALUES } from "./trade-reputation-limits";

export const tradeRatingInputSchema = z.object({
	comment: z.string().trim().max(TRADE_RATING.maxComment).default(""),
	value: z.enum(TRADE_RATING_VALUES),
});
export type TradeRatingInput = z.input<typeof tradeRatingInputSchema>;

/** The viewer's own rating on a trade offer. */
export const ownTradeRatingSchema = z.object({
	comment: z.string(),
	value: z.enum(TRADE_RATING_VALUES),
});

export const tradeReputationSchema = z.object({
	/** Ratings that count, by value. */
	negative: z.number(),
	neutral: z.number(),
	positive: z.number(),
	score: z.number(),
	/** Finished trades with other players, gifts left out. */
	trades: z.number(),
});
export type TradeReputation = z.infer<typeof tradeReputationSchema>;

export const reputationsSchema = z.object({
	/** By SteamID64; a player without a profile is left out. */
	players: z.record(z.string(), tradeReputationSchema),
});
export type Reputations = z.infer<typeof reputationsSchema>;

export const tradeRatingSchema = z.object({
	comment: z.string(),
	/** False: a newer rating of the same player replaced it in the score. */
	counted: z.boolean(),
	createdAt: z.string(),
	id: z.string(),
	rater: z.object({
		avatar: z.string(),
		name: z.string(),
		steamId: z.string(),
	}),
	value: z.enum(TRADE_RATING_VALUES),
});
export type TradeRating = z.infer<typeof tradeRatingSchema>;

export const playerReputationSchema = z.object({
	/** The viewer is staff and may remove a rating with a reason. */
	canRemove: z.boolean(),
	/** The viewer is the rated player and may report a rating. */
	canReport: z.boolean(),
	items: z.array(tradeRatingSchema),
	nextCursor: z.string().nullable(),
	/** The ratings are hidden (private inventory); the score stays public. */
	private: z.boolean(),
	reputation: tradeReputationSchema,
});
export type PlayerReputation = z.infer<typeof playerReputationSchema>;

export const tradeRatingDoneSchema = z.object({ ok: z.literal(true) });

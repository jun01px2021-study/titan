/**
 * Roulette (#848) wire contracts (`/api/casino/roulette/*`). One shared round
 * per table, played with Lucky Coins only. The rules, the spots and the limits
 * are in ./roulette-rules.
 */
import { z } from "zod";

import {
	ROULETTE_SPOTS,
	ROULETTE_TABLES,
	rouletteSpot,
} from "./roulette-rules";

export const rouletteTableSchema = z.enum(ROULETTE_TABLES);

export const rouletteTableQuerySchema = z.object({
	table: rouletteTableSchema.default("scrap"),
});

/* -------------------------------- requests -------------------------------- */

/** The limits of the table are checked by the service, on the merged bets. */
export const placeRouletteBetsSchema = z.strictObject({
	bets: z
		.array(
			z.strictObject({
				coins: z.number().int().min(1).max(1_000_000),
				spot: z
					.string()
					.max(20)
					.refine((id) => rouletteSpot(id) !== undefined, {
						message: "That is not a spot on the board.",
					}),
			})
		)
		.min(1)
		.max(ROULETTE_SPOTS.length),
	/** The round the player was shown: a later one is never bet on by mistake. */
	round: z.number().int().min(1),
	table: rouletteTableSchema,
});
export type PlaceRouletteBetsInput = z.infer<typeof placeRouletteBetsSchema>;

/* -------------------------------- responses ------------------------------- */

const playerSchema = z.object({
	avatar: z.string(),
	id: z.string(),
	name: z.string(),
	nameColor: z.string(),
	steamId: z.string(),
});

const betSchema = z.object({ coins: z.number(), spot: z.string() });

const settledBetSchema = betSchema.extend({
	/** What the bet gave back, the coins put in included; 0 when it lost. */
	payout: z.number(),
});
export type RouletteSettledBet = z.infer<typeof settledBetSchema>;

export const rouletteStatusSchema = z.enum(["open", "settled", "refunded"]);

export const rouletteRoundSchema = z.object({
	/** Lucky Coins on the board, everybody's. */
	coins: z.number(),
	/** Published before the first bet, checked on the fairness page after it. */
	hash: z.string(),
	number: z.number(),
	/** The most coins first. */
	players: z.array(z.object({ coins: z.number(), user: playerSchema })),
	publicSeed: z.string(),
	/** Null until the first bet starts the clock. */
	spinAt: z.string().nullable(),
});
export type RouletteRound = z.infer<typeof rouletteRoundSchema>;

export const roulettePastRoundSchema = z.object({
	coins: z.number(),
	hash: z.string(),
	number: z.number(),
	/** What the winning bets gave back. */
	payout: z.number(),
	players: z.number(),
	pocket: z.number(),
	settledAt: z.string(),
	table: rouletteTableSchema,
});
export type RoulettePastRound = z.infer<typeof roulettePastRoundSchema>;

export const rouletteSeatSchema = z.object({
	bets: z.array(settledBetSchema),
	coins: z.number(),
	id: z.string(),
	number: z.number(),
	payout: z.number(),
	/** Null while the round is open, and when it was given back. */
	pocket: z.number().nullable(),
	settledAt: z.string().nullable(),
	status: rouletteStatusSchema,
	table: rouletteTableSchema,
});
export type RouletteSeat = z.infer<typeof rouletteSeatSchema>;

export const rouletteViewSchema = z.object({
	/** The last pockets, newest first. */
	last: z.array(z.object({ number: z.number(), pocket: z.number() })),
	/** The viewer's bets in this round. */
	mine: rouletteSeatSchema.nullable(),
	/** The viewer's bets in the last round that was spun. */
	mineLast: rouletteSeatSchema.nullable(),
	/** The server's clock, for the countdown. */
	now: z.string(),
	round: rouletteRoundSchema,
	table: rouletteTableSchema,
	/** Players with a bet at each table now. */
	tables: z.array(
		z.object({ players: z.number(), table: rouletteTableSchema })
	),
});
export type RouletteView = z.infer<typeof rouletteViewSchema>;

const pageOf = <T extends z.ZodType>(item: T) =>
	z.object({ items: z.array(item), nextCursor: z.string().nullable() });

export const rouletteHistorySchema = pageOf(roulettePastRoundSchema);
export const rouletteSeatsSchema = pageOf(rouletteSeatSchema);

export const rouletteVerificationSchema = z.object({
	computedHash: z.string(),
	hash: z.string(),
	matches: z.boolean(),
	number: z.number(),
	pocket: z.number(),
	publicSeed: z.string(),
	serverSeed: z.string(),
	settledAt: z.string(),
	table: rouletteTableSchema,
});
export type RouletteVerification = z.infer<typeof rouletteVerificationSchema>;

/**
 * Crash (#155) wire contracts (`/api/casino/crash/*`). One shared round per
 * table, played with Lucky Coins only. The rules and the limits are in
 * ./crash-rules. Multipliers are whole hundredths: 231 is 2.31x.
 *
 * While a round is open no answer says when or where it crashes.
 */
import { z } from "zod";

import { CRASH_MIN_AUTO, CRASH_TABLES, CRASH_TOP } from "./crash-rules";

export const crashTableSchema = z.enum(CRASH_TABLES);

export const crashTableQuerySchema = z.object({
	table: crashTableSchema.default("scrap"),
});

/* -------------------------------- requests -------------------------------- */

/** The round the player was shown: a later one is never played by mistake. */
const roundSchema = z.number().int().min(1);

/** The limits of the table are checked by the service. */
export const placeCrashBetSchema = z.strictObject({
	/** Cashes out by itself here, in hundredths. Null: only by hand. */
	auto: z.number().int().min(CRASH_MIN_AUTO).max(CRASH_TOP).nullable(),
	coins: z.number().int().min(1).max(1_000_000),
	round: roundSchema,
	table: crashTableSchema,
});
export type PlaceCrashBetInput = z.infer<typeof placeCrashBetSchema>;

/** No multiplier in it: the server's clock says where the round is. */
export const crashCashOutSchema = z.strictObject({
	round: roundSchema,
	table: crashTableSchema,
});
export type CrashCashOutInput = z.infer<typeof crashCashOutSchema>;

/* -------------------------------- responses ------------------------------- */

const playerSchema = z.object({
	avatar: z.string(),
	id: z.string(),
	name: z.string(),
	nameColor: z.string(),
	steamId: z.string(),
});

export const crashStatusSchema = z.enum(["open", "settled", "refunded"]);

export const crashRoundSchema = z.object({
	/** Lucky Coins bet, everybody's. */
	coins: z.number(),
	/** Published before the first bet, checked on the fairness page after it. */
	hash: z.string(),
	number: z.number(),
	/** The most coins first. */
	players: z.array(
		z.object({
			/** Where the player got out; null while they are in. */
			cashout: z.number().nullable(),
			coins: z.number(),
			user: playerSchema,
		})
	),
	publicSeed: z.string(),
	/** The takeoff. Null until the first bet starts the clock. */
	startsAt: z.string().nullable(),
});
export type CrashRound = z.infer<typeof crashRoundSchema>;

export const crashPastRoundSchema = z.object({
	coins: z.number(),
	crash: z.number(),
	hash: z.string(),
	number: z.number(),
	/** What the cash-outs paid. */
	payout: z.number(),
	players: z.number(),
	settledAt: z.string(),
	table: crashTableSchema,
});
export type CrashPastRound = z.infer<typeof crashPastRoundSchema>;

export const crashSeatSchema = z.object({
	auto: z.number().nullable(),
	/** Null while the player is in, and when the bet lost or was given back. */
	cashout: z.number().nullable(),
	coins: z.number(),
	/** Null until the round is over, and when it was given back. */
	crash: z.number().nullable(),
	id: z.string(),
	number: z.number(),
	/** Lucky Coins the bet gave back, the bet included; 0 when it lost. */
	payout: z.number(),
	settledAt: z.string().nullable(),
	status: crashStatusSchema,
	table: crashTableSchema,
});
export type CrashSeat = z.infer<typeof crashSeatSchema>;

export const crashViewSchema = z.object({
	/** The last crash points, newest first. */
	last: z.array(z.object({ crash: z.number(), number: z.number() })),
	/** The viewer's bet in this round. */
	mine: crashSeatSchema.nullable(),
	/** The viewer's bet in the last round that crashed. */
	mineLast: crashSeatSchema.nullable(),
	/** The server's clock, for the countdown and the climb. */
	now: z.string(),
	round: crashRoundSchema,
	table: crashTableSchema,
	/** Players with a bet at each table now. */
	tables: z.array(z.object({ players: z.number(), table: crashTableSchema })),
});
export type CrashView = z.infer<typeof crashViewSchema>;

const pageOf = <T extends z.ZodType>(item: T) =>
	z.object({ items: z.array(item), nextCursor: z.string().nullable() });

export const crashHistorySchema = pageOf(crashPastRoundSchema);
export const crashSeatsSchema = pageOf(crashSeatSchema);

export const crashVerificationSchema = z.object({
	computedCrash: z.number(),
	computedHash: z.string(),
	crash: z.number(),
	hash: z.string(),
	/** Both the hash and the crash point come out of the seeds again. */
	matches: z.boolean(),
	number: z.number(),
	publicSeed: z.string(),
	serverSeed: z.string(),
	settledAt: z.string(),
	table: crashTableSchema,
});
export type CrashVerification = z.infer<typeof crashVerificationSchema>;

// In-game jackpot: its rules and the shapes of deposit, draw and
// /jackpot/current. Re-exported by domains/casino.ts (refunds:
// ../casino-jackpot.ts).
import { z } from "zod";

import { SteamId64 } from "../../common";
import { JackpotRoundId } from "../casino-jackpot";
import {
	Balance,
	CASINO_COINS_MAX,
	CASINO_LIMITS,
	Coins,
	FairProof,
} from "./shared";

/** Jackpot: at most 32 entrants per round (rulesets "Players: 2 - 32"). */
export const JACKPOT_MAX_ENTRANTS = 32;
/** Jackpot: at least 2 entrants before a draw (legacy timer starts at 2). */
export const JACKPOT_MIN_ENTRANTS = 2;
/** Jackpot countdown after the 2nd entrant (reset by every deposit). */
export const JACKPOT_COUNTDOWN_SECONDS = 15;

/* ---------------------------------- jackpot --------------------------------- */

export const JackpotDepositPayload = z
	.object({
		/** Credits: closed (STAKES_CLOSED, #1770). */
		amountCents: z
			.number()
			.int()
			.min(CASINO_LIMITS.jackpot.min)
			.max(CASINO_LIMITS.jackpot.max)
			.optional(),
		/** Lucky Coins to put in. */
		coins: z.number().int().min(1).max(CASINO_COINS_MAX).optional(),
		roundId: JackpotRoundId,
	})
	.superRefine((p, issue) => {
		if ((p.amountCents === undefined) === (p.coins === undefined)) {
			issue.addIssue({
				code: "custom",
				message: "Send coins (or amountCents), not both",
				path: ["coins"],
			});
		}
	});
export type JackpotDepositPayload = z.infer<typeof JackpotDepositPayload>;

export const JackpotDepositResult = z.object({
	balanceCents: Balance,
	balanceCoins: Coins,
	/** Chance of winning in basis points (1/100 %) at the time of the deposit. */
	chanceBp: z.number().int().min(0).max(10_000),
	depositCents: z.number().int(),
	depositCoins: Coins,
	entrants: z.number().int(),
	roundId: z.string(),
	/** The round was created by this deposit ("A new jackpot round has started"). */
	started: z.boolean(),
	totalCents: z.number().int(),
	totalCoins: Coins,
});
export type JackpotDepositResult = z.infer<typeof JackpotDepositResult>;

export const JackpotDrawPayload = z.object({ roundId: JackpotRoundId });
export type JackpotDrawPayload = z.infer<typeof JackpotDrawPayload>;

export const JackpotDrawResult = z.object({
	/** Winner's chance in basis points. */
	chanceBp: z.number().int().min(0).max(10_000),
	entrants: z.number().int(),
	proof: FairProof,
	roundId: z.string(),
	totalCents: z.number().int(),
	totalCoins: Coins,
	winnerDepositCents: z.number().int(),
	winnerDepositCoins: Coins,
	winnerName: z.string(),
	winnerSteamId: SteamId64,
});
export type JackpotDrawResult = z.infer<typeof JackpotDrawResult>;

/** `GET /casino/jackpot/current`: this server's open round (resume after a plugin reload). */
export const JackpotCurrent = z.object({
	round: z
		.object({
			entries: z.array(
				z.object({
					cents: z.number().int(),
					coins: Coins,
					name: z.string(),
					steamId: SteamId64,
				})
			),
			roundId: z.string(),
			serverSeedHash: z.string(),
			totalCents: z.number().int(),
			totalCoins: Coins,
		})
		.nullable(),
});
export type JackpotCurrent = z.infer<typeof JackpotCurrent>;

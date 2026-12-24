// Duels (coinflip, betrayal rock-paper-scissors): rules and the shapes of
// create, accept and cancel. Re-exported by domains/casino.ts.
import { z } from "zod";

import { ObjectIdString, SteamId64 } from "../../common";
import {
	Balance,
	CASINO_COINS_MAX,
	CASINO_LIMITS,
	Coins,
	FairProof,
} from "./shared";

/** A duel challenge expires after 30 s (legacy Timer_*Expire); accepts get a grace. */
export const DUEL_EXPIRE_SECONDS = 30;
/** Network / menu slack on top of the expiry for an accept. */
export const DUEL_ACCEPT_GRACE_SECONDS = 15;

export const DUEL_GAMES = ["coinflip", "rps"] as const;
export type DuelGame = (typeof DUEL_GAMES)[number];
export const COIN_SIDES = ["heads", "tails"] as const;
export const RPS_CHOICES = ["rock", "paper", "scissors"] as const;
export type RpsChoice = (typeof RPS_CHOICES)[number];
export const DuelChoice = z.enum([...COIN_SIDES, ...RPS_CHOICES]);
export type DuelChoice = z.infer<typeof DuelChoice>;

/** Who wins an rps round: 1 = a, -1 = b, 0 = draw. */
export function rpsOutcome(a: RpsChoice, b: RpsChoice): -1 | 0 | 1 {
	if (a === b) {
		return 0;
	}
	const beats: Record<RpsChoice, RpsChoice> = {
		paper: "rock",
		rock: "scissors",
		scissors: "paper",
	};
	return beats[a] === b ? 1 : -1;
}

/* ----------------------------------- duels ---------------------------------- */

export const DuelCreatePayload = z
	.object({
		/** Rps only: the choice the challenger *claims* to have made (bluff, shown to the opponent). */
		claimedChoice: z.enum(RPS_CHOICES).optional(),
		/** Coinflip: heads | tails; rps: rock | paper | scissors (sealed until settlement). */
		choice: DuelChoice,
		game: z.enum(DUEL_GAMES),
		opponentSteamId: SteamId64,
		/** Credits: closed above 0 (STAKES_CLOSED, #1770). */
		stakeCents: z
			.number()
			.int()
			.min(CASINO_LIMITS.duel.min)
			.max(CASINO_LIMITS.duel.max)
			.optional(),
		/** Lucky Coins each player puts in; 0 or left out is a free game. */
		stakeCoins: z.number().int().min(0).max(CASINO_COINS_MAX).optional(),
	})
	.superRefine((p, issue) => {
		const allowed: readonly string[] =
			p.game === "coinflip" ? COIN_SIDES : RPS_CHOICES;
		if (!allowed.includes(p.choice)) {
			issue.addIssue({
				code: "custom",
				message: `Invalid choice for ${p.game}`,
				path: ["choice"],
			});
		}
		if (p.game === "coinflip" && p.claimedChoice !== undefined) {
			issue.addIssue({
				code: "custom",
				message: "claimedChoice is rps only",
				path: ["claimedChoice"],
			});
		}
		if (p.stakeCents && p.stakeCoins) {
			issue.addIssue({
				code: "custom",
				message: "Send stakeCoins (or stakeCents), not both",
				path: ["stakeCoins"],
			});
		}
	});
export type DuelCreatePayload = z.infer<typeof DuelCreatePayload>;

export const DuelCreateResult = z.object({
	balanceCents: Balance,
	balanceCoins: Coins,
	claimedChoice: z.enum(RPS_CHOICES).nullable(),
	duelId: ObjectIdString,
	/** Unix seconds after which the challenge can no longer be accepted. */
	expiresAt: z.number().int(),
	game: z.enum(DUEL_GAMES),
	opponentSteamId: SteamId64,
	stakeCents: z.number().int(),
	stakeCoins: Coins,
});
export type DuelCreateResult = z.infer<typeof DuelCreateResult>;

export const DuelAcceptPayload = z.object({
	/** The challenger (must still be on the server). */
	challengerSteamId: SteamId64,
	choice: DuelChoice,
	duelId: ObjectIdString,
});
export type DuelAcceptPayload = z.infer<typeof DuelAcceptPayload>;

export const DuelAcceptResult = z.object({
	challengerChoice: DuelChoice,
	challengerSteamId: SteamId64,
	duelId: ObjectIdString,
	/** Coinflip: the side the coin landed on. */
	flip: z.enum(COIN_SIDES).nullable(),
	game: z.enum(DUEL_GAMES),
	opponentChoice: DuelChoice,
	opponentSteamId: SteamId64,
	outcome: z.enum(["challenger", "opponent", "draw"]),
	proof: FairProof.nullable(),
	stakeCents: z.number().int(),
	stakeCoins: Coins,
	/** Null on a draw (both stakes refunded). */
	winnerSteamId: SteamId64.nullable(),
});
export type DuelAcceptResult = z.infer<typeof DuelAcceptResult>;

export const DUEL_CANCEL_REASONS = [
	"withdraw",
	"expired",
	"cancelled",
] as const;

export const DuelCancelPayload = z.object({
	duelId: ObjectIdString,
	reason: z.enum(DUEL_CANCEL_REASONS),
});
export type DuelCancelPayload = z.infer<typeof DuelCancelPayload>;

export const DuelCancelResult = z.object({
	challengerSteamId: SteamId64,
	duelId: ObjectIdString,
	game: z.enum(DUEL_GAMES),
	opponentSteamId: SteamId64,
	reason: z.enum(DUEL_CANCEL_REASONS),
	refundedCents: z.number().int(),
	refundedCoins: Coins,
});
export type DuelCancelResult = z.infer<typeof DuelCancelResult>;

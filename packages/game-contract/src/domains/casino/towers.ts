// Towers: the shapes of start, step and cashout. Re-exported by
// domains/casino.ts (rules and pay: ../casino-towers.ts).
import { z } from "zod";

import { ObjectIdString } from "../../common";
import { TOWERS_DIFFICULTIES } from "../casino-towers";
import { Balance, CASINO_LIMITS, Coins } from "./shared";

/* ----------------------------------- towers --------------------------------- */

export const TowersStartPayload = z.object({
	difficulty: z.enum(TOWERS_DIFFICULTIES),
	/** Credits on top of the coins: closed (STAKES_CLOSED, #1770). Leave out. */
	stakeCents: z
		.number()
		.int()
		.min(CASINO_LIMITS.towers.min)
		.max(CASINO_LIMITS.towers.max)
		.optional(),
});
export type TowersStartPayload = z.infer<typeof TowersStartPayload>;

export const TowersStartResult = z.object({
	balanceCents: Balance,
	columns: z.number().int(),
	difficulty: z.enum(TOWERS_DIFFICULTIES),
	/** Lucky Coins left after the start. */
	luckyCoins: Coins,
	/** Multiplier (tenths) after clearing each row of a run with a credit stake; else empty. */
	multipliers: z.array(z.number().int()),
	/** Credits (cents) claiming pays after clearing each row. */
	payouts: z.array(z.number().int()),
	/** Stake refunded from a previous unfinished run that this start replaced. */
	replacedRefundCents: z.number().int(),
	/** Lucky Coins given back from that run. */
	replacedRefundCoins: Coins,
	runId: ObjectIdString,
	/** sha256 of the run's server seed (the layout is fixed at start). */
	serverSeedHash: z.string(),
	stakeCents: z.number().int(),
	totalRows: z.number().int(),
});
export type TowersStartResult = z.infer<typeof TowersStartResult>;

/** Columns of one row as revealed after a loss or a finished run (1-based bomb columns). */
export const TowersRowReveal = z.object({
	bombs: z.array(z.number().int().min(1).max(3)),
});

export const TowersStepPayload = z.object({
	/** 1-based staircase (medium: 1–2). */
	column: z.number().int().min(1).max(3),
	runId: ObjectIdString,
});
export type TowersStepPayload = z.infer<typeof TowersStepPayload>;

export const TowersStepResult = z.object({
	balanceCents: Balance,
	/** Rows cleared after this step. */
	cleared: z.number().int(),
	column: z.number().int(),
	/** Full layout, revealed when the run ended (lost or finished). */
	layout: z.array(TowersRowReveal).nullable(),
	/** Tenths of a credit stake; 0 for a Lucky Coins run. */
	multiplier: z.number().int(),
	/** Credits paid (finished run: auto cash-out at the top). */
	payoutCents: z.number().int(),
	/** Bomb columns of the row that was just played. */
	rowBombs: z.array(z.number().int()),
	runId: ObjectIdString,
	safe: z.boolean(),
	stakeCents: z.number().int(),
	status: z.enum(["active", "lost", "cashedOut"]),
	totalRows: z.number().int(),
});
export type TowersStepResult = z.infer<typeof TowersStepResult>;

export const TowersCashoutPayload = z.object({ runId: ObjectIdString });
export type TowersCashoutPayload = z.infer<typeof TowersCashoutPayload>;

export const TowersCashoutResult = z.object({
	balanceCents: Balance,
	cleared: z.number().int(),
	difficulty: z.enum(TOWERS_DIFFICULTIES),
	layout: z.array(TowersRowReveal),
	/** Tenths of a credit stake; 0 for a Lucky Coins run. */
	multiplier: z.number().int(),
	payoutCents: z.number().int(),
	/** Lucky Coins given back (left before the first row). */
	refundedCoins: Coins,
	runId: ObjectIdString,
	stakeCents: z.number().int(),
});
export type TowersCashoutResult = z.infer<typeof TowersCashoutResult>;

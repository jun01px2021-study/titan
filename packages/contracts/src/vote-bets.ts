// Bets on the outcome of a community vote (#397): free Lucky Coins only, 18 and
// over. Staff turn them on for one vote. The winners share the whole pool by
// stake, nothing is kept; without a clear result everybody gets the stake back.
import { z } from "zod";

import { coinStakeSchema } from "./coinflip";

const DAY_MS = 86_400_000;

/** One transaction ends all bets of a vote, so their number has a limit. */
export const VOTE_BET_MAX_PLAYERS = 500;

/** Bets close this long before the end of the vote at the earliest. */
export const VOTE_BET_CLOSE_MS = DAY_MS;

/**
 * When the bets on a vote close: at half of its voting time, but never more
 * than 24 hours before the end. Later votes can still change the result then.
 */
export function voteBetsCloseAt(createdAt: Date, endsAt: Date): Date {
	const half = Math.floor((endsAt.getTime() - createdAt.getTime()) / 2);
	return new Date(endsAt.getTime() - Math.min(half, VOTE_BET_CLOSE_MS));
}

/** Why the players of a vote got their stakes back. */
export const VOTE_BET_REFUNDS = [
	"closed",
	"deleted",
	"no-bets",
	"no-votes",
	"no-winner",
	"off",
	"one-option",
	"reset",
	"tie",
] as const;
export type VoteBetRefund = (typeof VOTE_BET_REFUNDS)[number];

/** One sentence for each, on the page of the vote and in the bell. */
export const VOTE_BET_REFUND_TEXT: Record<VoteBetRefund, string> = {
	closed: "The vote was closed early.",
	deleted: "The vote was deleted.",
	"no-bets": "Nobody bet on this vote.",
	"no-votes": "Nobody voted.",
	"no-winner": "Nobody bet on the winning option.",
	off: "Staff turned the bets off.",
	"one-option": "All bets were on the same option.",
	reset: "Lucky Coins were reset before the vote ended.",
	tie: "The vote ended in a tie.",
};

export type VoteBetPoolStatus = "open" | "refunded" | "settled";
export type VoteBetStatus = "lost" | "open" | "refunded" | "won";

/** POST /api/workshop/votes/:id/bets */
export const placeVoteBetSchema = z.strictObject({
	coins: coinStakeSchema,
	optionId: z.string().regex(/^[a-f0-9]{24}$/, "Invalid id"),
});
export type PlaceVoteBetInput = z.infer<typeof placeVoteBetSchema>;

/** The player's whole bet on the vote after it. */
export const placeVoteBetResultSchema = z.object({
	coins: z.number().int(),
	optionId: z.string(),
});
export type PlaceVoteBetResult = z.infer<typeof placeVoteBetResultSchema>;

/** PUT /api/workshop/votes/:id/bets (staff), and its answer. */
export const voteBetsSwitchSchema = z.strictObject({ on: z.boolean() });
export type VoteBetsSwitch = z.infer<typeof voteBetsSwitchSchema>;

/** The bets on a vote as its page shows them; none without bets. */
export interface VoteBetsView {
	/** Players who bet. */
	betCount: number;
	/** A bet can still be made. */
	bettingOpen: boolean;
	closesAt: string;
	/** Lucky Coins in the pool, everybody's. */
	coins: number;
	mine: {
		coins: number;
		optionId: string;
		/** Coins given back or won, the stake included. */
		payout: number;
		status: VoteBetStatus;
	} | null;
	/** The viewer made the vote, so they cannot bet on it. */
	own: boolean;
	/** Why the stakes went back; null otherwise. */
	refund: VoteBetRefund | null;
	status: VoteBetPoolStatus;
	/** Coins per option; null while the results are hidden from the viewer. */
	totals: { coins: number; optionId: string }[] | null;
	winnerOptionId: string | null;
}

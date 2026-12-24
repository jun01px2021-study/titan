// Pure rules for the bets on a vote (#397), no database: when staff can turn
// them on, and who gets what when the vote ends.
import {
	VOTE_BET_MAX_PLAYERS,
	type VoteBetRefund,
	voteBetsCloseAt,
} from "@hype/contracts/vote-bets";
import { nextUtcWeekday, WEEKDAY } from "@hype/db/lib/utc-week";

import { isVotingOpen } from "./vote-rules";

/** Time between the end of a vote and the weekly reset, so its winners can spend. */
export const RESET_MARGIN_MS = 3_600_000;

export interface BettableVote {
	allowVotingTickets?: boolean | null;
	createdAt: Date;
	deleted?: boolean;
	endsAt?: Date | null;
	result?: string;
}

export interface BetsBlocked {
	code:
		| "COINS_RESET_FIRST"
		| "NO_END_DATE"
		| "TICKETS_ALLOWED"
		| "TOO_FEW_OPTIONS"
		| "TOO_LATE"
		| "VOTE_CLOSED";
	message: string;
}

/**
 * Why staff cannot turn bets on for a vote now; null when they can. Voting
 * tickets are sold, so with them somebody could buy the result. Lucky Coins are
 * reset every Sunday 00:00 UTC, coins in a game included (#1770), so the vote
 * has to end before the next one.
 */
export function betsBlocked(
	vote: BettableVote,
	options: number,
	now: Date
): BetsBlocked | null {
	if (!isVotingOpen(vote, now.getTime())) {
		return { code: "VOTE_CLOSED", message: "This vote is closed" };
	}
	if (!vote.endsAt) {
		return {
			code: "NO_END_DATE",
			message: "Bets need a vote with an end date",
		};
	}
	if (vote.allowVotingTickets) {
		return {
			code: "TICKETS_ALLOWED",
			message: "Bets need a vote without voting tickets",
		};
	}
	if (options < 2) {
		return {
			code: "TOO_FEW_OPTIONS",
			message: "Bets need a vote with at least two options",
		};
	}
	if (voteBetsCloseAt(vote.createdAt, vote.endsAt) <= now) {
		return {
			code: "TOO_LATE",
			message: "It is too late for bets: this vote ends soon",
		};
	}
	const reset = nextUtcWeekday(now, WEEKDAY.sunday, 0).getTime();
	if (vote.endsAt.getTime() > reset - RESET_MARGIN_MS) {
		return {
			code: "COINS_RESET_FIRST",
			message:
				"Lucky Coins are reset on Sunday 00:00 UTC, before this vote ends. Turn bets on after the last reset before its end.",
		};
	}
	return null;
}

export const poolFull = (players: number): boolean =>
	players >= VOTE_BET_MAX_PLAYERS;

export interface Stake {
	coins: number;
	optionId: string;
}

/** Normal votes per option; an option without votes may be left out. */
export type Ballots = ReadonlyMap<string, number>;

export interface VoteBetOutcome {
	/** One for each stake, in the same order; the stake itself on a refund. */
	payouts: number[];
	/** null: the winners share the pool. */
	refund: VoteBetRefund | null;
	/** The option with the most votes, when there is one. */
	winnerId: string | null;
}

export const refundAll = (
	stakes: readonly Stake[],
	refund: VoteBetRefund,
	winnerId: string | null = null
): VoteBetOutcome => ({
	payouts: stakes.map((stake) => stake.coins),
	refund,
	winnerId,
});

/** The option with the most votes, "tie" for two of them, null without votes. */
export function winnerOf(ballots: Ballots): string | "tie" | null {
	const best = Math.max(0, ...ballots.values());
	if (best === 0) {
		return null;
	}
	const top = [...ballots].filter(([, votes]) => votes === best);
	return top.length === 1 ? (top[0]?.[0] ?? null) : "tie";
}

/** `coins` of the pool by `stake`, rounded down (whole numbers below 2^53). */
function shareOf(pool: number, stake: number, winning: number): number {
	const product = pool * stake;
	return (product - (product % winning)) / winning;
}

/**
 * What each stake gets when the vote ended: the winners share the whole pool by
 * stake. The coins that rounding leaves go to the largest winning stake (the
 * first one of equal stakes), so the pool is always paid out to the last coin.
 */
export function voteBetOutcome(
	stakes: readonly Stake[],
	ballots: Ballots
): VoteBetOutcome {
	const winner = winnerOf(ballots);
	if (stakes.length === 0) {
		return refundAll(stakes, "no-bets");
	}
	if (winner === null) {
		return refundAll(stakes, "no-votes");
	}
	if (winner === "tie") {
		return refundAll(stakes, "tie");
	}
	if (new Set(stakes.map((stake) => stake.optionId)).size < 2) {
		return refundAll(stakes, "one-option", winner);
	}
	const won = (stake: Stake) => stake.optionId === winner;
	const pool = stakes.reduce((sum, stake) => sum + stake.coins, 0);
	const winning = stakes.reduce(
		(sum, stake) => sum + (won(stake) ? stake.coins : 0),
		0
	);
	if (winning === 0) {
		return refundAll(stakes, "no-winner", winner);
	}
	const payouts = stakes.map((stake) =>
		won(stake) ? shareOf(pool, stake.coins, winning) : 0
	);
	const left = pool - payouts.reduce((sum, coins) => sum + coins, 0);
	let largest = -1;
	for (const [index, stake] of stakes.entries()) {
		if (won(stake) && stake.coins > (stakes[largest]?.coins ?? 0)) {
			largest = index;
		}
	}
	return {
		payouts: payouts.map((coins, index) =>
			index === largest ? coins + left : coins
		),
		refund: null,
		winnerId: winner,
	};
}

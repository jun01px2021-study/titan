// bun test apps/server/src/services/workshop/vote-bet-rules.test.ts
// When staff can turn bets on, and who gets what at the end (#397).
import { describe, expect, test } from "bun:test";
import { VOTE_BET_MAX_PLAYERS } from "@hype/contracts/vote-bets";

import {
	type BettableVote,
	betsBlocked,
	poolFull,
	type Stake,
	voteBetOutcome,
	winnerOf,
} from "./vote-bet-rules";

// 3 June 2026 is a Wednesday, so Lucky Coins are reset on 7 June 00:00 UTC.
const NOW = new Date("2026-06-03T12:00:00.000Z");
const VOTE: BettableVote = {
	createdAt: new Date("2026-06-03T06:00:00.000Z"),
	endsAt: new Date("2026-06-05T12:00:00.000Z"),
};

const blockedBy = (over: Partial<BettableVote>, options = 2, now = NOW) =>
	betsBlocked({ ...VOTE, ...over }, options, now)?.code ?? null;

describe("betsBlocked", () => {
	test("an open vote with an end date and no tickets can have bets", () => {
		expect(blockedBy({})).toBeNull();
	});

	test("no end date, tickets, one option, closed", () => {
		expect(blockedBy({ endsAt: null })).toBe("NO_END_DATE");
		expect(blockedBy({ allowVotingTickets: true })).toBe("TICKETS_ALLOWED");
		expect(blockedBy({}, 1)).toBe("TOO_FEW_OPTIONS");
		expect(blockedBy({ result: "closed" })).toBe("VOTE_CLOSED");
		expect(blockedBy({ endsAt: NOW })).toBe("VOTE_CLOSED");
	});

	test("too late from the moment the bets would close", () => {
		const closes = new Date("2026-06-04T12:00:00.000Z");
		expect(blockedBy({}, 2, new Date(closes.getTime() - 1))).toBeNull();
		expect(blockedBy({}, 2, closes)).toBe("TOO_LATE");
	});

	test("the vote ends an hour before the weekly reset at the latest", () => {
		expect(
			blockedBy({ endsAt: new Date("2026-06-06T23:00:00.000Z") })
		).toBeNull();
		expect(blockedBy({ endsAt: new Date("2026-06-06T23:00:01.000Z") })).toBe(
			"COINS_RESET_FIRST"
		);
	});
});

test("a pool is full at its last player", () => {
	expect(poolFull(VOTE_BET_MAX_PLAYERS - 1)).toBe(false);
	expect(poolFull(VOTE_BET_MAX_PLAYERS)).toBe(true);
});

test("winnerOf: most votes, a tie, nobody voted", () => {
	expect(
		winnerOf(
			new Map([
				["a", 2],
				["b", 3],
			])
		)
	).toBe("b");
	expect(
		winnerOf(
			new Map([
				["a", 3],
				["b", 3],
				["c", 1],
			])
		)
	).toBe("tie");
	expect(winnerOf(new Map())).toBeNull();
	expect(winnerOf(new Map([["a", 0]]))).toBeNull();
});

const stake = (optionId: string, coins: number): Stake => ({ coins, optionId });
const A_WINS = new Map([
	["a", 2],
	["b", 1],
]);
const sum = (list: readonly number[]) => list.reduce((x, y) => x + y, 0);

describe("voteBetOutcome", () => {
	test("the winners share the whole pool by stake", () => {
		const stakes = [stake("a", 100), stake("a", 300), stake("b", 200)];
		expect(voteBetOutcome(stakes, A_WINS)).toEqual({
			payouts: [150, 450, 0],
			refund: null,
			winnerId: "a",
		});
	});

	test("coins left over go to the largest stake, the first of equal ones", () => {
		// 10 coins by 1, 2 and 2 of 5 are 2, 4 and 4: nothing left.
		expect(
			voteBetOutcome(
				[stake("a", 1), stake("a", 2), stake("a", 2), stake("b", 5)],
				A_WINS
			).payouts
		).toEqual([2, 4, 4, 0]);
		// 6 coins by 1, 2 and 2 of 5 are 1.2, 2.4 and 2.4: one left.
		expect(
			voteBetOutcome(
				[stake("a", 1), stake("a", 2), stake("a", 2), stake("b", 1)],
				A_WINS
			).payouts
		).toEqual([1, 3, 2, 0]);
	});

	test("large stakes are paid to the last coin", () => {
		const stakes = [
			...Array.from({ length: 250 }, (_, i) => stake("a", 1_000_000 - i)),
			...Array.from({ length: 250 }, (_, i) => stake("b", 999_983 - i)),
		];
		const { payouts } = voteBetOutcome(stakes, A_WINS);
		expect(sum(payouts)).toBe(sum(stakes.map((one) => one.coins)));
		expect(payouts.every((coins) => Number.isSafeInteger(coins))).toBe(true);
		expect(payouts.slice(0, 250).every((n, i) => n >= 1_000_000 - i)).toBe(
			true
		);
	});

	test("without a clear winner everybody gets the stake back", () => {
		const both = [stake("a", 100), stake("b", 50)];
		const tie = new Map([
			["a", 1],
			["b", 1],
		]);
		expect(voteBetOutcome(both, tie)).toEqual({
			payouts: [100, 50],
			refund: "tie",
			winnerId: null,
		});
		expect(voteBetOutcome(both, new Map()).refund).toBe("no-votes");
		expect(voteBetOutcome(both, new Map([["c", 1]]))).toEqual({
			payouts: [100, 50],
			refund: "no-winner",
			winnerId: "c",
		});
		expect(voteBetOutcome([stake("a", 100)], A_WINS)).toEqual({
			payouts: [100],
			refund: "one-option",
			winnerId: "a",
		});
		expect(voteBetOutcome([], A_WINS).refund).toBe("no-bets");
	});
});

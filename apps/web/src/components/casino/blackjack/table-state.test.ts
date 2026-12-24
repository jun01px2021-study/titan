/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import type { BlackjackEnded } from "@hype/contracts/blackjack";
import {
	BLACKJACK_LIMITS,
	BLACKJACK_SEATS,
	BLACKJACK_TABLES,
} from "@hype/contracts/blackjack-rules";

import {
	askedOf,
	BLACKJACK_CHIPS,
	betError,
	dealtLetters,
	handsBySeat,
	insuranceOffer,
	isTableFull,
	lastBet,
	newerView,
	shownRound,
} from "./table-state";
import { handOf, seatOf, viewOf } from "./test-view";

const ended: BlackjackEnded = {
	dealer: ["9s", "Tc"],
	number: 4,
	seats: [seatOf(0, [handOf("Th9h", { done: true, result: "push" })])],
	settledAt: "2030-01-01T00:00:00.000Z",
};

describe("the bet", () => {
	test("one tap of any chip is a bet the table takes", () => {
		for (const table of BLACKJACK_TABLES) {
			const { max, min } = BLACKJACK_LIMITS[table];
			const chips = BLACKJACK_CHIPS[table];
			expect(chips[0]).toBe(min);
			expect(chips.toSorted((a, b) => a - b)).toEqual([...chips]);
			expect(Math.max(...chips)).toBeLessThanOrEqual(max);
		}
	});

	test("counts what is placed, what waits and the balance", () => {
		const bet = { balance: 100, placed: 0, slip: 0, table: "scrap" } as const;
		expect(betError({ ...bet, add: 50 })).toBeNull();
		expect(betError({ ...bet, add: 25, placed: 20, slip: 10 })).toContain("50");
		expect(betError({ ...bet, add: 5, balance: 14, slip: 10 })).toContain(
			"enough"
		);
		// The coins of a placed bet have left the balance already.
		expect(betError({ ...bet, add: 5, balance: 5, placed: 40 })).toBeNull();
		expect(betError({ ...bet, add: 50, balance: null })).toBeNull();
	});

	test("the last one comes back without its double or its split", () => {
		expect(lastBet(null)).toBeNull();
		expect(lastBet(seatOf(0, [handOf("5h6h")]))).toBe(10);
		const doubled = handOf("5h6hTc", { coins: 20, doubled: true });
		expect(lastBet(seatOf(0, [doubled]))).toBe(10);
		expect(lastBet(seatOf(0, [handOf("8h2c"), doubled]))).toBe(10);
	});

	test("a full table takes only those who sit at it", () => {
		const seats = Array.from({ length: BLACKJACK_SEATS }, (_, at) =>
			seatOf(at, [handOf("")])
		);
		expect(isTableFull(viewOf({ seats }))).toBe(true);
		expect(isTableFull(viewOf({ seats }, { mine: 2 }))).toBe(false);
		expect(isTableFull(viewOf({ seats: seats.slice(1) }))).toBe(false);
	});
});

describe("what is shown", () => {
	test("the round before stays until somebody bets, or as long as it is held", () => {
		const free = viewOf({}, { last: ended, mineLast: 0 });
		expect(shownRound(free, false)).toMatchObject({
			dealer: ["9s", "Tc"],
			mine: 0,
			number: 4,
			over: true,
		});
		const bet = viewOf(
			{ seats: [seatOf(0, [handOf("")])] },
			{ last: ended, mineLast: 0 }
		);
		expect(shownRound(bet, true).number).toBe(4);
		expect(shownRound(bet, false)).toMatchObject({ number: 5, over: false });
	});

	test("cards that are dealt are shown at once", () => {
		const view = viewOf(
			{
				dealer: ["9s"],
				phase: "playing",
				seats: [seatOf(0, [handOf("Th9h")])],
				turn: { hand: 0, position: 0 },
			},
			{ last: ended }
		);
		expect(shownRound(view, true)).toMatchObject({ dealer: ["9s"], number: 5 });
	});

	test("an older answer never takes a card or a bet back", () => {
		const old = viewOf({ number: 5, step: 3 });
		const later = viewOf({ number: 5, step: 4 });
		expect(newerView(undefined, old)).toBe(old);
		expect(newerView(old, later)).toBe(later);
		expect(newerView(later, old)).toEqual(later);
		const next = viewOf({ number: 6, step: 0 });
		expect(newerView(later, next)).toBe(next);
		const bet = viewOf({ seats: [seatOf(0, [handOf("")])] });
		expect(newerView(bet, viewOf())).toEqual(bet);
		const other = viewOf({ number: 1 }, { table: "refined" });
		expect(newerView(next, other)).toBe(other);
	});
});

describe("what is asked", () => {
	const seats = [seatOf(0, [handOf("Th9h")]), seatOf(1, [handOf("8h8d")])];

	test("a move only of the player whose turn it is", () => {
		const round = {
			phase: "playing",
			seats,
			turn: { hand: 0, position: 1 },
		} as const;
		expect(askedOf(viewOf(round, { mine: 1 }))).toBe("move");
		expect(askedOf(viewOf(round, { mine: 0 }))).toBe("wait");
		expect(askedOf(viewOf(round))).toBe("wait");
		expect(askedOf(viewOf())).toBe("bet");
	});

	test("insurance once, and not of a bet of 1", () => {
		const round = { phase: "insurance", seats } as const;
		expect(askedOf(viewOf(round, { mine: 0 }))).toBe("insurance");
		expect(askedOf(viewOf(round))).toBe("wait");
		expect(insuranceOffer(seatOf(0, [handOf("Th9h", { coins: 11 })]))).toBe(5);
		expect(insuranceOffer(seatOf(0, [handOf("Th9h", { coins: 1 })]))).toBe(0);
		const answered = seatOf(0, [handOf("Th9h")], { insurance: 0 });
		expect(insuranceOffer(answered)).toBe(0);
	});
});

describe("the fairness page", () => {
	const hands = [["Th9h"], ["8h2cTs", "8dKc"]].map((seat) =>
		seat.map((cards) => handOf(cards).cards)
	);

	test("names every hand and marks the cards that were dealt", () => {
		expect(handsBySeat(hands).map(({ name, split }) => [name, split])).toEqual([
			["Seat 1", false],
			["Seat 2, hand 1", true],
			["Seat 2, hand 2", true],
		]);
		expect(dealtLetters(["9s", "Tc"], hands)).toBe(18);
	});
});

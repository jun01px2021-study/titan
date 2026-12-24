/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { endedOf, handOf, seatOf, viewOf } from "./test-view";
import {
	handName,
	nameOf,
	raiseLabel,
	seatWords,
	statusWords,
	tableNews,
	visitorWords,
	waitWords,
	worthOf,
} from "./words";

const two = [seatOf(0), seatOf(1)];
const played = [seatOf(0, handOf()), seatOf(1, handOf())];

test("names", () => {
	expect(handName("scrap", 12)).toBe("Scrap hand 12");
	expect(nameOf(seatOf(2))).toBe("Player 3");
	expect(nameOf(null)).toBe("A player");
	expect(worthOf(["Ah", "Ad"], [])).toBe("");
	expect(worthOf(["Ah", "Ad"], ["2c", "7s", "9h"])).toBe("Pair of aces");
});

test("a raise says what it is", () => {
	const options = { call: 0, max: 100, min: 2 };
	expect(raiseLabel(10, options, 0)).toBe("Bet");
	expect(raiseLabel(10, options, 4)).toBe("Raise to");
	expect(raiseLabel(100, options, 4)).toBe("All in");
});

test("a chair says why its player does not play", () => {
	const folded = seatOf(0, handOf({ folded: true }));
	const allIn = seatOf(0, handOf(), { stack: 0 });
	expect(seatWords(folded, true)).toBe("Folded");
	expect(seatWords(allIn, true)).toBe("All in");
	expect(seatWords(seatOf(0, handOf()), true)).toBeNull();
	expect(seatWords(seatOf(0), true)).toBe("In from the next hand");
	expect(seatWords(seatOf(0), false)).toBeNull();
	expect(seatWords(seatOf(0, null, { out: true }), false)).toBe("Sitting out");
	expect(seatWords(seatOf(0, null, { stack: 0 }), false)).toBe("Out of coins");
});

describe("the line on the table", () => {
	test("between two hands", () => {
		expect(statusWords(viewOf(), null)).toBe("Every chair is free");
		const alone = viewOf({ seats: [seatOf(0)] });
		expect(statusWords(alone, null)).toBe("Waiting for a second player");
		const ready = viewOf({ seats: two });
		expect(statusWords(ready, 5)).toBe("Cards in 5 s");
		expect(statusWords(ready, 0)).toBe("Dealing the cards");
	});

	test("while a hand runs", () => {
		const view = viewOf({ playing: true, seats: played, turn: 0 });
		expect(statusWords(view, 8)).toBe("Player 1 plays, 8 s");
		expect(statusWords(view, 0)).toBe("Player 1 plays, time is up");
		expect(statusWords({ ...view, mine: 0 }, 8)).toBe("Your turn, 8 s");
		const over = viewOf({ playing: true, seats: played });
		expect(statusWords(over, null)).toBe("The hand is over");
	});
});

test("the bar tells a player what they wait for", () => {
	const waits = (seat = seatOf(0), playing = true) =>
		waitWords(viewOf({ playing, seats: [seat, seatOf(1)] }, { mine: 0 }));
	expect(waitWords(viewOf())).toBe("");
	expect(waits(seatOf(0, handOf()))).toBe("Your turn comes soon.");
	expect(waits(seatOf(0, handOf(), { stack: 0 }))).toBe(
		"You are all in. The cards decide."
	);
	expect(waits(seatOf(0, handOf({ folded: true })))).toBe(
		"You folded. The next hand comes soon."
	);
	expect(waits()).toContain("pay the big blind of 2.");
	expect(waits(seatOf(0), false)).toBe("The next hand is about to start.");
	expect(waits(seatOf(0, null, { out: true }), false)).toContain("10 minutes");
});

test("the bar tells a visitor how to get a chair", () => {
	const visitor = { lost: false, picked: null, signedIn: true };
	const full = viewOf({ seats: [0, 1, 2, 3, 4, 5].map((at) => seatOf(at)) });
	expect(visitorWords(viewOf(), { ...visitor, signedIn: false })).toBe(
		"Sign in to take a chair."
	);
	expect(visitorWords(viewOf(), visitor)).toBe(
		"Pick a free chair to sit down."
	);
	expect(visitorWords(viewOf(), { ...visitor, picked: 2 })).toContain(
		"Somebody took that chair."
	);
	expect(visitorWords(full, visitor)).toContain("Every chair is taken.");
	expect(visitorWords(viewOf(), { ...visitor, lost: true })).toContain(
		"went back to your wallet"
	);
});

describe("a screen reader hears", () => {
	const before = viewOf({ playing: true, seats: played, turn: 0 }, { mine: 1 });
	/** The table after player 1 played and it is player 2's turn. */
	const after = (hand: ReturnType<typeof handOf>, high = 0, board = [""]) =>
		viewOf(
			{
				board: board.filter(Boolean),
				button: 0,
				high,
				playing: true,
				seats: [seatOf(0, hand), seatOf(1, handOf())],
				step: 1,
				turn: 1,
			},
			{ mine: 1 }
		);

	test("what the others did and what it costs", () => {
		expect(tableNews(before, after(handOf({ acted: true })), [])).toBe(
			"Player 1 checks. Your turn. You can check."
		);
		expect(tableNews(before, after(handOf({ folded: true })), [])).toContain(
			"Player 1 folds."
		);
		const bet = after(handOf({ bet: 6, coins: 16 }), 6);
		expect(tableNews(before, bet, ["Ah", "Td"])).toBe(
			"Player 1 bets 6 lucky coins. Your turn. You have Ace of hearts, 10 of diamonds. A call costs 6 lucky coins."
		);
	});

	test("the new cards on the table", () => {
		const flop = after(handOf(), 0, ["2c", "7s", "9h"]);
		expect(tableNews(before, flop, [])).toContain(
			"On the table: 2 of clubs, 7 of spades, 9 of hearts."
		);
	});

	test("the deal, the end, and nothing twice", () => {
		expect(tableNews(viewOf(), before, [])).toBe(
			"The cards are dealt. Player 1 plays."
		);
		expect(tableNews(before, before, [])).toBe("");
		const last = endedOf([
			seatOf(0, handOf()),
			seatOf(1, handOf({ payout: 20 })),
		]);
		expect(tableNews(before, viewOf({}, { last, mine: 1 }), [])).toBe(
			"You win 20 lucky coins. Everybody else folded."
		);
		expect(tableNews(before, viewOf({}, { last, mine: null }), [])).toContain(
			"20 lucky coins."
		);
	});
});

/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { handOf, seatOf, viewOf } from "./test-view";
import {
	dealerWords,
	endWords,
	handsWords,
	resultWords,
	roundName,
	statusWords,
	tableNews,
	waitWords,
} from "./words";

const seats = [seatOf(0, [handOf("Th9h")]), seatOf(1, [handOf("8h8d")])];
const turnOf = (position: number, step: number, mine: number | null = 1) =>
	viewOf(
		{
			dealer: ["9s"],
			phase: "playing",
			seats,
			step,
			turn: { hand: 0, position },
		},
		{ mine }
	);

describe("the words on the table", () => {
	test("say what a hand is worth", () => {
		expect(roundName("scrap", 12)).toBe("Scrap round 12");
		expect(handsWords([handOf("Ah6c")])).toBe("Soft 17");
		// After a split 21 with two cards is no blackjack.
		expect(handsWords([handOf("AhTc"), handOf("Th8c6d")])).toBe(
			"21 and Bust, 24"
		);
		expect(handsWords([handOf("AhTc")])).toBe("Blackjack");
		expect(dealerWords([])).toBe("");
		expect(dealerWords(["As"])).toBe("Shows an ace");
		expect(dealerWords(["Ks"])).toBe("Shows 10");
		expect(dealerWords(["Ks", "7c"])).toBe("17");
	});

	test("say a result only where the cards do not", () => {
		expect(resultWords("win")).toBe("Won");
		expect(resultWords("bust")).toBeNull();
		expect(resultWords(null)).toBeNull();
		expect(endWords(seatOf(0, []))).toBe("No win this round.");
		expect(endWords(seatOf(0, [], { coins: 5, payout: 12 }))).toBe(
			"Your cards paid 12 lucky coins."
		);
		expect(endWords(seatOf(0, [], { coins: 5, payout: 5 }))).toBe(
			"You got 5 lucky coins back."
		);
	});

	test("say what the clock is for", () => {
		expect(statusWords(viewOf(), null)).toBe("The first bet starts the clock");
		expect(statusWords(viewOf({ seats }), 9)).toBe("Cards in 9 s");
		expect(statusWords(viewOf({ seats }), 0)).toBe("No more bets");
		expect(statusWords(turnOf(1, 1), 8)).toBe("Your turn, 8 s");
		expect(statusWords(turnOf(0, 1), 8)).toBe("Player 1 plays, 8 s");
		expect(statusWords(turnOf(0, 1), 0)).toBe("Player 1 plays, time is up");
	});

	test("say why a player waits", () => {
		expect(waitWords(turnOf(0, 1, null))).toBe(
			"You can bet when this round is over."
		);
		expect(waitWords(turnOf(0, 1))).toBe("Your turn comes soon.");
	});
});

describe("what a screen reader hears", () => {
	test("nothing while nothing has changed", () => {
		expect(tableNews(turnOf(0, 1), turnOf(0, 1))).toBe("");
		expect(tableNews(viewOf(), viewOf({ seats }))).toBe("");
	});

	test("the viewer's own turn with every open card", () => {
		expect(tableNews(turnOf(0, 1), turnOf(1, 2))).toBe(
			"Your turn. You have 8 of hearts, 8 of diamonds: 16. The dealer shows 9 of spades."
		);
	});

	test("the turn of another player", () => {
		expect(tableNews(turnOf(0, 1, null), turnOf(1, 2, null))).toBe(
			"Player 2 plays with 16."
		);
	});

	test("the end of a round, once", () => {
		const over = viewOf(
			{ number: 6 },
			{
				last: {
					dealer: ["9s", "8c"],
					number: 5,
					seats: [seatOf(0, [handOf("Th9h")], { payout: 20 })],
					settledAt: "2030-01-01T00:00:00.000Z",
				},
				mineLast: 0,
			}
		);
		expect(tableNews(turnOf(0, 1, 0), over)).toBe(
			"The dealer has 17. You have 19. Your cards paid 20 lucky coins."
		);
		expect(tableNews(over, over)).toBe("");
	});
});

// The blackjack rules (#848): the decks, what hands are worth, the moves, every
// payout and its rounding, and the limits of the tables.
import { describe, expect, test } from "bun:test";

import {
	BLACKJACK_LIMITS,
	BLACKJACK_TABLES,
	type BlackjackResult,
	blackjackDecks,
	blackjackLimitError,
	blackjackPlays,
	cardName,
	cardRank,
	cardSuit,
	dealerDraws,
	handLabel,
	handPayout,
	handResult,
	handValue,
	insuranceCost,
	insurancePayout,
	isBlackjack,
	isBust,
	isCard,
	isFull,
	playCost,
	splitCards,
} from "./blackjack-rules";

const hand = (text: string) => text.split(" ").filter(Boolean);

describe("the cards", () => {
	test("six decks hold every card six times", () => {
		const cards = blackjackDecks();
		expect(cards).toHaveLength(312);
		expect(cards.every(isCard)).toBe(true);
		expect(new Set(cards).size).toBe(52);
		expect(cards.filter((card) => card === "Ah")).toHaveLength(6);
	});

	test("have names, a rank and a suit", () => {
		expect(cardName("Ah")).toBe("Ace of hearts");
		expect(cardName("Tc")).toBe("10 of clubs");
		expect(cardName("7d")).toBe("7 of diamonds");
		expect(cardRank("Ts")).toBe("10");
		expect(cardRank("Qs")).toBe("Q");
		expect(cardSuit("Qs")).toBe("spades");
		expect(isCard("1h")).toBe(false);
		expect(splitCards("AhTc")).toEqual(["Ah", "Tc"]);
		expect(splitCards("")).toEqual([]);
	});
});

describe("what a hand is worth", () => {
	test.each([
		["", 0, false],
		["7h 9c", 16, false],
		["Kh Qd", 20, false],
		["Ah 6d", 17, true],
		["Ah Ad", 12, true],
		["Ah Ad 9c", 21, true],
		["Ah 6d Tc", 17, false],
		["Ah Kd", 21, true],
		["Ah Ad Ac As", 14, true],
		["Th 9d 5c", 24, false],
	] as const)("%s is %i", (cards, total, soft) => {
		expect(handValue(hand(cards))).toEqual({ soft, total });
	});

	test("21 with two cards is a blackjack, with three it is not", () => {
		expect(isBlackjack(hand("Ah Kd"))).toBe(true);
		expect(isBlackjack(hand("7h 7d 7c"))).toBe(false);
		expect(isBlackjack(hand("Ah 9d"))).toBe(false);
	});

	test("21 and more take no card, more than 21 is bust", () => {
		expect(isFull(hand("7h 7d 7c"))).toBe(true);
		expect(isFull(hand("7h 7d 6c"))).toBe(false);
		expect(isBust(hand("7h 7d 7c"))).toBe(false);
		expect(isBust(hand("Th 7d 5c"))).toBe(true);
	});

	test("the dealer draws to 16 and stands on every 17", () => {
		expect(dealerDraws(hand("Th 6d"))).toBe(true);
		expect(dealerDraws(hand("Th 7d"))).toBe(false);
		expect(dealerDraws(hand("Ah 5d"))).toBe(true);
		expect(dealerDraws(hand("Ah 6d"))).toBe(false);
	});

	test("reads as a player says it", () => {
		expect(handLabel(hand("Ah 6d"))).toBe("Soft 17");
		expect(handLabel(hand("Th 7d"))).toBe("17");
		expect(handLabel(hand("Ah Kd"))).toBe("Blackjack");
		expect(handLabel(hand("Ah Kd"), true)).toBe("21");
		expect(handLabel(hand("Th 7d 9c"))).toBe("Bust, 26");
	});
});

describe("the moves", () => {
	const playsOf = (cards: string, more: string[] = []) =>
		blackjackPlays(
			[cards, ...more].map((text) => ({
				cards: hand(text),
				coins: 10,
				done: false,
			})),
			0
		);

	test("two cards can double, and split when they are worth the same", () => {
		expect(playsOf("5h 6h")).toEqual(["hit", "stand", "double"]);
		expect(playsOf("8h 8c")).toEqual(["hit", "stand", "double", "split"]);
		expect(playsOf("Kh Tc")).toContain("split");
	});

	test("three cards can only hit or stand, and a split hand is not split again", () => {
		expect(playsOf("5h 6h 2c")).toEqual(["hit", "stand"]);
		expect(playsOf("8h 8c", ["8d 2c"])).toEqual(["hit", "stand", "double"]);
	});

	test("a finished hand, or none, has no move", () => {
		const done = { cards: hand("Th 9h"), coins: 10, done: true };
		expect(blackjackPlays([done], 0)).toEqual([]);
		expect(blackjackPlays([], 0)).toEqual([]);
	});

	test("double and split cost the coins on the hand, insurance half the bet", () => {
		expect(playCost("double", { coins: 15 })).toBe(15);
		expect(playCost("split", { coins: 15 })).toBe(15);
		expect(playCost("hit", { coins: 15 })).toBe(0);
		expect(playCost("stand", { coins: 15 })).toBe(0);
		expect(insuranceCost(15)).toBe(7);
		expect(insuranceCost(1)).toBe(0);
	});
});

describe("results and payouts", () => {
	test.each([
		["Ah Kd", "Th 9c", false, "blackjack"],
		["Ah Kd", "Ac Kc", false, "push"],
		["Ah Kd", "7c 7d 7h", false, "blackjack"],
		["7h 7d 7c", "Ac Kc", false, "lose"],
		["Ah Kd", "Th 9c", true, "win"],
		["Ah Kd", "7c 7d 7h", true, "push"],
		["Th 9d", "Th 8c", false, "win"],
		["Th 9d", "Th 9c", false, "push"],
		["Th 8d", "Th 9c", false, "lose"],
		["Th 2d", "Th 6c 9c", false, "win"],
		["Th 6d 9d", "Th 6c 9c", false, "bust"],
	] as const)("%s against %s, split %p: %s", (mine, dealer, split, result) => {
		expect(handResult(hand(mine), hand(dealer), split)).toBe(result);
	});

	test("what each result gives back for 10 coins", () => {
		const paid: Record<BlackjackResult, number> = {
			blackjack: 25,
			bust: 0,
			lose: 0,
			push: 10,
			win: 20,
		};
		for (const [result, coins] of Object.entries(paid)) {
			expect(handPayout(result as BlackjackResult, 10)).toBe(coins);
		}
	});

	test("3 to 2 is rounded down to whole coins", () => {
		const won = (coins: number) => handPayout("blackjack", coins) - coins;
		expect([1, 2, 3, 5, 15, 99, 5000].map(won)).toEqual([
			1, 3, 4, 7, 22, 148, 7500,
		]);
	});

	test("insurance pays 2 to 1 on a dealer blackjack and is lost else", () => {
		expect(insurancePayout(5, hand("Ah Kd"))).toBe(15);
		expect(insurancePayout(5, hand("Ah 9d"))).toBe(0);
		expect(insurancePayout(5, hand("Ah 4d 6c"))).toBe(0);
		expect(insurancePayout(0, hand("Ah Kd"))).toBe(0);
	});
});

describe("the limits", () => {
	test("a bet is inside the limits of its table", () => {
		for (const table of BLACKJACK_TABLES) {
			const { max, min } = BLACKJACK_LIMITS[table];
			expect(blackjackLimitError(table, min)).toBeNull();
			expect(blackjackLimitError(table, max)).toBeNull();
			expect(blackjackLimitError(table, min - 1)).toContain("smallest");
			expect(blackjackLimitError(table, max + 1)).toContain("most");
		}
	});
});

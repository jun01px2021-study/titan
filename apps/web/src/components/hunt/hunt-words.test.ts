/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { HUNT_CARDS, type HuntView } from "@hype/contracts/hunt";

import { showInMenu, WON_IN_MENU_MS } from "./hunt-in-menu";
import {
	countdown,
	endWords,
	heldLine,
	huntRules,
	leavesTogether,
} from "./hunt-words";

const NOW = Date.parse("2099-01-01T00:00:00.000Z");
const inMs = (ms: number) => new Date(NOW + ms).toISOString();

describe("the countdown", () => {
	test.each([
		[1000, "0:01"],
		[309_000, "5:09"],
		[3_599_000, "59:59"],
		[4_800_000, "1h 20m"],
		[183_600_000, "2d 3h"],
	])("%p ms", (ms, text) => {
		expect(countdown(inMs(ms), NOW)).toBe(text);
	});

	test("nothing without a time, at it and after it", () => {
		expect(countdown(null, NOW)).toBeNull();
		expect(countdown(inMs(0), NOW)).toBeNull();
		expect(countdown(inMs(-5000), NOW)).toBeNull();
	});
});

describe("the menu row", () => {
	test("shows while a hunt runs and for two weeks after", () => {
		expect(showInMenu({ endedAt: null, state: "running" }, NOW)).toBe(true);
		const won = { endedAt: inMs(0), state: "won" } as const;
		expect(showInMenu(won, NOW + 1)).toBe(true);
		expect(showInMenu(won, NOW + WON_IN_MENU_MS)).toBe(false);
		const over = { endedAt: inMs(0), state: "over" } as const;
		expect(showInMenu(over, NOW + 1)).toBe(true);
	});

	test("does not show without a hunt or an answer", () => {
		expect(showInMenu(null, NOW)).toBe(false);
		expect(showInMenu(undefined, NOW)).toBe(false);
	});
});

test("the rule about playing is there only while cards go back", () => {
	expect(huntRules(null).join(" ")).not.toContain("back into play");
	expect(huntRules(7).at(-1)).toContain("10 minutes in 7 days");
});

/** Nine cards; only their numbers and names matter here. */
const CARDS = HUNT_CARDS.map(({ card, image, name }) => ({
	card,
	foundAt: null,
	foundBy: null,
	foundMap: null,
	image,
	itemId: String(card),
	name,
}));

test("cards that leave at the same moment stand together, the next first", () => {
	const hunt = { cards: CARDS } as HuntView;
	expect(
		leavesTogether(hunt, [
			{ at: inMs(9000), card: 1 },
			{ at: inMs(1000), card: 3 },
			{ at: inMs(9000), card: 2 },
		])
	).toEqual([
		{ at: inMs(1000), cards: "Pyro Card" },
		{ at: inMs(9000), cards: "Scout Card, Soldier Card" },
	]);
});

describe("how a hunt ended", () => {
	const winner = { name: "Winner", steamId: "76561197960287931" };

	test("the first with all nine", () => {
		const hunt = { cards: CARDS, winner, winnerCards: 9 };
		expect(endWords(hunt, false).title).toBe("Winner won");
		expect(endWords(hunt, false).text).toContain("The first player with all");
		expect(endWords(hunt, true).title).toBe("You won the hunt");
		// A hunt from before the count was kept.
		expect(endWords({ ...hunt, winnerCards: null }, false).text).toContain(
			"The first player with all"
		);
	});

	test("the most cards when the time was up", () => {
		const hunt = { cards: CARDS, winner, winnerCards: 4 };
		expect(endWords(hunt, false).text).toContain("4 of 9");
		expect(endWords(hunt, true).text).toContain("You had the most cards");
	});

	test("nobody", () => {
		const hunt = { cards: CARDS, winner: null, winnerCards: null };
		expect(endWords(hunt, false).title).toBe("Nobody won");
	});
});

test("the cards in hand", () => {
	expect(heldLine(3, 9)).toBe("You have 3 of 9 cards");
	expect(heldLine(9, 9)).toBe("You have all 9 cards");
});

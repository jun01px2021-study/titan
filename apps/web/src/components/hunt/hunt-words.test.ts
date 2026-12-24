/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { countdown, heldLine, showInMenu, WON_IN_MENU_MS } from "./hunt-words";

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
	test("shows while a hunt runs and for two weeks after a win", () => {
		expect(showInMenu({ endedAt: null, state: "running" }, NOW)).toBe(true);
		const won = { endedAt: inMs(0), state: "won" } as const;
		expect(showInMenu(won, NOW + 1)).toBe(true);
		expect(showInMenu(won, NOW + WON_IN_MENU_MS)).toBe(false);
	});

	test("does not show without a hunt or an answer", () => {
		expect(showInMenu(null, NOW)).toBe(false);
		expect(showInMenu(undefined, NOW)).toBe(false);
	});
});

test("the cards in hand", () => {
	expect(heldLine(3, 9)).toBe("You have 3 of 9 cards");
	expect(heldLine(9, 9)).toBe("You have all 9 cards");
});

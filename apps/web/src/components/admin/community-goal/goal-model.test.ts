import { describe, expect, test } from "bun:test";

import {
	GOAL_RANGE,
	limitText,
	numbersText,
	SHARE_RANGE,
	typedNumber,
} from "./goal-model";

const NUMBERS = {
	goal: 750_000,
	limited: null,
	players: 1240,
	playersSeen: 1240,
	pointsPerHelper: 2400,
	sharePercent: 22.5,
	shareSource: "measured",
	weeks: [12],
} as const;

describe("community goal page", () => {
	test("says the numbers in one line", () => {
		expect(numbersText({ ...NUMBERS, weeks: [12] })).toBe(
			"1,240 players, 22.5% help, 2,400 points each"
		);
	});

	test("says why a goal was held up or down", () => {
		const text = (limited: "down" | "up" | null) =>
			limitText({ ...NUMBERS, limited, weeks: [12] });
		expect(text(null)).toBeNull();
		expect(text("up")).toContain("quieter");
		expect(text("down")).toContain("busier");
	});

	test("an empty field is automatic, a wrong one is refused", () => {
		expect(typedNumber(" ", GOAL_RANGE)).toBeNull();
		expect(typedNumber("2,500,000", GOAL_RANGE)).toBe(2_500_000);
		expect(typedNumber("0", GOAL_RANGE)).toBeUndefined();
		expect(typedNumber("1.5", GOAL_RANGE)).toBeUndefined();
		expect(typedNumber("many", GOAL_RANGE)).toBeUndefined();
		expect(typedNumber("12.5", SHARE_RANGE)).toBe(12.5);
		expect(typedNumber("101", SHARE_RANGE)).toBeUndefined();
	});
});

import { describe, expect, test } from "bun:test";

import {
	noRewardWords,
	type RewardAllowance,
	rewardLimitWords,
} from "./challenge-reward-limit";

const NOW = Date.parse("2026-03-04T20:00:00Z"); // a Wednesday
const day = (used: number, limit = 3) => ({
	limit,
	resetsAt: "2026-03-05T00:00:00.000Z",
	used,
});
const week = (used: number, limit = 10) => ({
	limit,
	resetsAt: "2026-03-09T00:00:00.000Z",
	used,
});
const words = (allowance: RewardAllowance, at = NOW) =>
	rewardLimitWords(allowance, at);

describe("rewardLimitWords", () => {
	test("says nothing without a limit", () => {
		expect(rewardLimitWords(undefined, NOW)).toBeNull();
		expect(words({ day: null, week: null })).toBeNull();
	});

	test("counts the rewards that are left", () => {
		expect(words({ day: day(1), week: null })).toEqual({
			full: false,
			text: "1 of 3 rewards today",
		});
		expect(words({ day: null, week: week(4) })?.text).toBe(
			"4 of 10 rewards this week"
		);
		expect(words({ day: day(1), week: week(4) })?.text).toBe(
			"1 of 3 rewards today, 4 of 10 this week"
		);
	});

	test("says when a full day or week opens again", () => {
		expect(words({ day: day(3), week: week(4) })).toEqual({
			full: true,
			text: "3 of 3 rewards today, more in 4 h",
		});
		expect(words({ day: day(3), week: week(10) })?.text).toBe(
			"10 of 10 rewards this week, more in 4 d 4 h"
		);
	});

	test("a limit lowered during the day is full, never over", () => {
		expect(words({ day: day(5), week: null })?.text).toBe(
			"3 of 3 rewards today, more in 4 h"
		);
	});

	test("starts from 0 again after the reset", () => {
		const later = Date.parse("2026-03-06T00:00:00Z");
		expect(words({ day: day(3), week: null }, later)).toEqual({
			full: false,
			text: "0 of 3 rewards today",
		});
	});
});

test("a finished challenge names the limit that stopped it", () => {
	expect(noRewardWords("day")).toBe("No reward: the daily limit was reached");
	expect(noRewardWords("week")).toBe("No reward: the weekly limit was reached");
});

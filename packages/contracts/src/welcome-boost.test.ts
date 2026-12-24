import { describe, expect, test } from "bun:test";

import {
	boostTimeLeft,
	WELCOME_BOOST_DEFAULT_RULES,
	welcomeBonusText,
	welcomeBoostRulesSchema,
} from "./welcome-boost";

describe("welcome boost", () => {
	test("the numbers of the issue are the defaults, off until launch", () => {
		expect(WELCOME_BOOST_DEFAULT_RULES).toEqual({
			breakDays: 365,
			creditsOn: false,
			enabled: false,
			newCreditPercent: 50,
			newDays: 7,
			newPercent: 50,
			returningDays: 7,
			returningPercent: 50,
			startCredits: 1000,
			startMinutes: 10,
		});
	});

	test("a boost always ends before the break that gives the next one", () => {
		expect(welcomeBoostRulesSchema.safeParse({ newDays: 31 }).success).toBe(
			false
		);
		expect(welcomeBoostRulesSchema.safeParse({ breakDays: 29 }).success).toBe(
			false
		);
	});

	test("the bonus in words", () => {
		expect(welcomeBonusText(50)).toBe("+50% XP");
		expect(welcomeBonusText(50, 50)).toBe("+50% XP and credits");
		expect(welcomeBonusText(50, 30, "％")).toBe("+50％ XP and +30％ credits");
	});

	test("time left", () => {
		const now = Date.parse("2026-01-01T00:00:00Z");
		const left = (seconds: number) =>
			boostTimeLeft(new Date(now + seconds * 1000).toISOString(), now);
		expect(left(7 * 86_400)).toBe("7d");
		expect(left(7 * 86_400 - 1)).toBe("6d 23h");
		expect(left(5 * 3600 + 12 * 60)).toBe("5h 12m");
		expect(left(3600)).toBe("1h");
		expect(left(30)).toBe("1m");
		expect(left(0)).toBe("");
		expect(boostTimeLeft("", now)).toBe("");
	});
});

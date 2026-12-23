import { describe, expect, test } from "bun:test";

import {
	DAILY_DROP_WEIGHT,
	DAILY_FREQUENCIES,
	dailyFrequency,
	dailyGoalRange,
} from "./daily-contract-rules";

describe("how often a daily contract drops", () => {
	test("every choice reads back from the number it is stored as", () => {
		for (const frequency of DAILY_FREQUENCIES) {
			expect(dailyFrequency(DAILY_DROP_WEIGHT[frequency])).toBe(frequency);
		}
	});

	test("one stored before the choice existed is normal", () => {
		expect(dailyFrequency(undefined)).toBe("normal");
		expect(dailyFrequency(null)).toBe("normal");
	});
});

test("an amount may ask for more than a count", () => {
	expect(dailyGoalRange("amount")).toEqual({ max: 1_000_000, min: 1 });
	expect(dailyGoalRange("count")).toEqual({ max: 10_000, min: 1 });
});

import { describe, expect, test } from "bun:test";

import { weeklyDropsSchema } from "./item-history";
import { weeklyDropsGoalSchema } from "./servers";
import {
	WEEKLY_DROPS_DEFAULT,
	WEEKLY_DROPS_HOURS,
	WEEKLY_DROPS_MAX,
	weeklyDropsDue,
	weeklyDropsNumber,
} from "./weekly-drops";

const HOUR = 3600;

describe("weekly drops", () => {
	test("come due in even steps of active play, and no more than the goal", () => {
		const step = (WEEKLY_DROPS_HOURS * HOUR) / WEEKLY_DROPS_DEFAULT;
		const due = (seconds: number) =>
			weeklyDropsDue(seconds, WEEKLY_DROPS_DEFAULT);
		expect(step).toBe(2 * HOUR);
		expect(due(0)).toBe(0);
		expect(due(step - 1)).toBe(0);
		expect(due(step)).toBe(1);
		expect(due(3 * step - 1)).toBe(2);
		expect(due(3 * step)).toBe(3);
		expect(due(WEEKLY_DROPS_HOURS * HOUR)).toBe(WEEKLY_DROPS_DEFAULT);
		expect(due(100 * HOUR)).toBe(WEEKLY_DROPS_DEFAULT);
	});

	test("none are due when it is off or the time makes no sense", () => {
		expect(weeklyDropsDue(100 * HOUR, 0)).toBe(0);
		expect(weeklyDropsDue(-HOUR, WEEKLY_DROPS_DEFAULT)).toBe(0);
	});

	test("the setting takes 0 to the most, in the form and in the API", () => {
		for (const [typed, saved] of [
			["0", 0],
			[" 7 ", 7],
			["21", WEEKLY_DROPS_MAX],
		] as const) {
			expect(weeklyDropsNumber(typed)).toBe(saved);
			expect(weeklyDropsGoalSchema.parse(saved)).toBe(saved);
		}
		for (const typed of ["", " ", "22", "-1", "2.5", "1e1", "many"]) {
			expect(weeklyDropsNumber(typed)).toBeNull();
		}
		for (const sent of [22, -1, 2.5, "7", null, Number.NaN]) {
			expect(weeklyDropsGoalSchema.safeParse(sent).success).toBe(false);
		}
	});

	test("the answer for the site is two counts", () => {
		expect(weeklyDropsSchema.parse({ count: 3, goal: 7 })).toEqual({
			count: 3,
			goal: 7,
		});
	});
});

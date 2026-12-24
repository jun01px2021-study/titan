// Bonus steps of a contract (#1003) and what they pay (#1795). Pure: no database.
import { describe, expect, test } from "bun:test";

import {
	bonusCentsOf,
	earnedBonusCents,
	isBonus,
	stepDone,
	stepsComplete,
} from "./steps";

const needed = { goal: 10 };
const bonus = { data: { bonus: true }, goal: 5 };

describe("stepsComplete", () => {
	test("a contract without a bonus needs every task, as before", () => {
		const tasks = [needed, { data: { module: "x" }, goal: 2 }];
		expect(tasks.some(isBonus)).toBe(false);
		expect(stepsComplete(tasks, [10, 1])).toBe(false);
		expect(stepsComplete(tasks, [10])).toBe(false);
		expect(stepsComplete(tasks, [10, 2])).toBe(true);
	});

	test("a bonus is not needed, and is not enough", () => {
		expect(stepsComplete([needed, bonus], [10, 0])).toBe(true);
		expect(stepsComplete([needed, bonus], [9, 5])).toBe(false);
	});

	test("only a saved `true` makes a bonus", () => {
		expect(isBonus({ data: { bonus: "true" } })).toBe(false);
		expect(isBonus({ data: null })).toBe(false);
		expect(isBonus({})).toBe(false);
	});
});

describe("what a bonus pays", () => {
	const paid = (bonusCents: unknown, progress = 5) => ({
		data: { bonus: true, bonusCents },
		goal: 5,
		progress,
	});

	test("only a bonus with a whole, positive amount pays", () => {
		expect(bonusCentsOf(paid(500))).toBe(500);
		expect(bonusCentsOf({ data: { bonusCents: 500 }, goal: 5 })).toBe(0);
		for (const cents of [undefined, null, 0, -500, 0.5, "500", Number.NaN]) {
			expect(bonusCentsOf(paid(cents))).toBe(0);
		}
		expect(bonusCentsOf(bonus)).toBe(0);
	});

	test("a finished bonus pays, an open one does not", () => {
		expect(stepDone(paid(500, 4))).toBe(false);
		expect(stepDone({ data: { bonus: true }, goal: 0, progress: 0 })).toBe(
			false
		);
		expect(earnedBonusCents([needed, paid(500), paid(300, 4)])).toBe(500);
		expect(earnedBonusCents([paid(500), paid(300)])).toBe(800);
		expect(earnedBonusCents([needed, bonus])).toBe(0);
	});
});

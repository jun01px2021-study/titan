// Bonus steps of a contract (#1003). Pure: no database.
import { describe, expect, test } from "bun:test";

import { isBonus, stepsComplete } from "./steps";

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

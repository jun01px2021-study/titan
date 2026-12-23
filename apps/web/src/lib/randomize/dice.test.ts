import { describe, expect, test } from "bun:test";

import { makeDice } from "./dice";

const LIST = ["a", "b", "c", "d", "e"];

describe("makeDice", () => {
	test("one seed always rolls the same", () => {
		const rolls = (seed: number) => {
			const dice = makeDice(seed);
			return Array.from({ length: 20 }, () => dice.int(1, 6));
		};
		expect(rolls(7)).toEqual(rolls(7));
		expect(rolls(7)).not.toEqual(rolls(8));
	});

	test("whole numbers stay in range and reach both ends", () => {
		const dice = makeDice(1);
		const seen = new Set(Array.from({ length: 500 }, () => dice.int(2, 5)));
		expect([...seen].sort()).toEqual([2, 3, 4, 5]);
	});

	test("a shuffle keeps every item once and leaves the list alone", () => {
		const before = [...LIST];
		const mixed = makeDice(3).shuffle(LIST);
		expect([...mixed].sort()).toEqual(before);
		expect(LIST).toEqual(before);
	});

	test("a weight of nothing is never picked", () => {
		const dice = makeDice(5);
		for (let roll = 0; roll < 200; roll += 1) {
			expect(dice.weighted(LIST, (item) => (item === "c" ? 1 : 0))).toBe("c");
		}
	});

	test("an empty list has nothing to pick", () => {
		expect(() => makeDice(1).pick([])).toThrow();
	});
});

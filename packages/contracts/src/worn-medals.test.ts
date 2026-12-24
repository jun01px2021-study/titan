import { describe, expect, test } from "bun:test";

import { MEDAL_ITEMS, medalItemFunction } from "./medal-items";
import { isWornMedal } from "./worn-medals";

describe("worn level medals (#204)", () => {
	test("every career and prestige medal can be worn, and no other", () => {
		const worn = MEDAL_ITEMS.filter((medal) =>
			isWornMedal(medalItemFunction(medal.id))
		).map((medal) => medal.id);
		const levels = MEDAL_ITEMS.map((medal) => medal.id).filter(
			(id) => id.startsWith("career-") || id.startsWith("prestige-")
		);
		expect(worn).toEqual(levels);
		// 6 grades of 8 numerals and 5 metals of 5 stars.
		expect(worn).toHaveLength(73);
	});

	test("an unknown tier or an empty function is no level medal", () => {
		for (const fn of [
			null,
			undefined,
			"",
			"career-0-1",
			"medal:career-6-1",
			"medal:career-0-9",
			"medal:career-0-0",
			"medal:prestige-5-1",
			"medal:prestige-0-6",
			"medal:career-0-1x",
		]) {
			expect(isWornMedal(fn)).toBe(false);
		}
	});
});

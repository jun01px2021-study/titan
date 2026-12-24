import { describe, expect, test } from "bun:test";

import { typedBonus } from "./bonus-form";

describe("the bonus staff type", () => {
	test("is none, a bonus, or wrong", () => {
		expect(typedBonus("none", "", "")).toBeNull();
		expect(typedBonus("xp", "100", "24")).toEqual({
			hours: 24,
			kind: "xp",
			strength: 100,
		});
		expect(typedBonus("xp", "201", "24")).toBeUndefined();
		expect(typedBonus("drops", "4", "24")).toBeUndefined();
		expect(typedBonus("drops", "3", "73")).toBeUndefined();
		expect(typedBonus("drops", "", "24")).toBeUndefined();
	});
});

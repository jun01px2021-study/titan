import { describe, expect, test } from "bun:test";

import { AUTO_IDS, errorsOf, formOf, ruleOfForm, wholeGems } from "./form";

const form = formOf(null);

test("wholeGems reads whole numbers only", () => {
	expect(wholeGems("1,500")).toBe(1500);
	expect(wholeGems("0")).toBe(0);
	for (const text of ["", "1.5", "-3", "many"]) {
		expect(wholeGems(text)).toBeNull();
	}
});

test("a saved rule comes back out of the form as it was", () => {
	for (const rule of [
		{ hour: 0, kind: "daily" },
		{ hour: 23, kind: "weekly", weekday: 6 },
		{ kind: "threshold", threshold: 1500 },
	] as const) {
		const saved = formOf({
			keep: 50,
			nextRunAt: null,
			pausedReason: null,
			rule,
			status: "off",
		});
		expect(ruleOfForm(saved)).toEqual(rule);
		expect(saved.keep).toBe("50");
		expect(Object.values(errorsOf(saved)).every((e) => e === null)).toBe(true);
	}
});

describe("errorsOf", () => {
	test("the gems to keep must be a whole number", () => {
		expect(errorsOf({ ...form, keep: "" })[AUTO_IDS.keep]).toBeString();
		expect(errorsOf({ ...form, keep: "2000000" })[AUTO_IDS.keep]).toBeString();
	});

	test("a threshold is checked only when it is used, and must pass keep", () => {
		const low = { ...form, keep: "100", threshold: "100" };
		expect(errorsOf(low)[AUTO_IDS.threshold]).toBeNull();
		const used = { ...low, kind: "threshold" } as const;
		expect(errorsOf(used)[AUTO_IDS.threshold]).toBeString();
		expect(
			errorsOf({ ...used, threshold: "101" })[AUTO_IDS.threshold]
		).toBeNull();
		expect(
			errorsOf({ ...used, keep: "0", threshold: "9" })[AUTO_IDS.threshold]
		).toBeString();
	});
});

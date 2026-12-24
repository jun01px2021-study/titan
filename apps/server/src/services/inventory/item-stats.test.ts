// The stats of a kept weapon in TF2's words (#1651): which are good and bad,
// a value that goes the other way, and the ones TF2 never shows.
import { describe, expect, test } from "bun:test";

import { itemStats, statRange, weaponStats } from "./item-stats";

const one = (id: number, value: number) => itemStats([{ id, value }])[0];

describe("itemStats", () => {
	test("words good and bad stats as TF2 does", () => {
		expect(one(2, 1.5)).toEqual({ text: "+50% damage bonus", tone: "good" });
		expect(one(6, 0.1)).toEqual({
			text: "+90% faster firing speed",
			tone: "good",
		});
		expect(one(411, 3)).toEqual({
			text: "+3 degrees random projectile deviation",
			tone: "bad",
		});
		expect(one(181, 2)).toEqual({
			text: "No self inflicted blast damage taken",
			tone: "good",
		});
	});

	test("words a value that goes the other way by its opposite", () => {
		expect(one(2, 0.8)).toEqual({ text: "-20% damage penalty", tone: "bad" });
		expect(one(6, 1.5)).toEqual({
			text: "50% slower firing speed",
			tone: "bad",
		});
	});

	test("writes a giant's big numbers readably", () => {
		expect(one(2, 1900)?.text).toBe("+189,900% damage bonus");
	});

	test("leaves out hidden, unknown and neutral stats", () => {
		expect(
			itemStats([
				{ id: 328, value: 1 },
				{ id: 999_999, value: 2 },
				{ id: 2, value: 1 },
			])
		).toEqual([]);
		expect(itemStats(null)).toEqual([]);
	});

	test("puts good ones first and says each line once", () => {
		const lines = itemStats([
			{ id: 411, value: 3 },
			{ id: 2, value: 1.5 },
			{ id: 2, value: 1.5 },
		]);
		expect(lines.map((line) => line.tone)).toEqual(["good", "bad"]);
	});
});

describe("weaponStats", () => {
	const texts = (attrs: { id: number; value: number }[]) =>
		weaponStats({ attrs, defindex: 45 }).map((line) => line.text);

	test("adds what the TF2 weapon has by itself", () => {
		// The Force-A-Nature: faster, more pellets, less damage, two shots.
		const lines = texts([{ id: 411, value: 3 }]);
		expect(lines).toContain("+50% faster firing speed");
		expect(lines).toContain("-10% damage penalty");
		expect(lines).toContain("-66% clip size");
		expect(lines).toContain("+3 degrees random projectile deviation");
	});

	test("the copy's own value of a stat counts", () => {
		const lines = texts([{ id: 6, value: 0.2 }]);
		expect(lines).toContain("+80% faster firing speed");
		expect(lines).not.toContain("+50% faster firing speed");
	});

	test("a weapon without stats of its own has only the copy's", () => {
		const attrs = [{ id: 2, value: 1.5 }];
		expect(weaponStats({ attrs, defindex: 15 })).toEqual(itemStats(attrs));
		expect(weaponStats({ attrs: null, defindex: null })).toEqual([]);
	});
});

describe("statRange (#1838)", () => {
	test("puts both ends of a roll in TF2's words", () => {
		expect(statRange(2, 1.05, 1.2)).toEqual({
			numbers: "+5% to +20%",
			text: "+5% to +20% damage bonus",
			tone: "good",
		});
	});

	test("a stat that is there or not has no range", () => {
		expect(statRange(2, 1.2, 1.2)?.numbers).toBeNull();
	});
});

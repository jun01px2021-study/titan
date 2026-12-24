// The stats of a kept weapon (#1651): the copy's own and those of the TF2
// weapon it is. The words are tested in @hype/contracts/stats.
import { describe, expect, test } from "bun:test";
import { itemStats } from "@hype/contracts/stats/item-stats";

import { weaponStats } from "./item-stats";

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

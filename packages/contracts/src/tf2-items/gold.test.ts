import { describe, expect, test } from "bun:test";

import { ALWAYS_GOLD, GOLD_WEAPONS, gameDefindex, goldWeapon } from "./gold";

describe("gold weapons", () => {
	test("a stock weapon is gold under its twin's number", () => {
		expect(goldWeapon(13)?.defindex).toBe(200);
		expect(goldWeapon(200)?.defindex).toBe(200);
		expect(goldWeapon(18)?.picture).toBe(
			"backpack/weapons/w_models/w_rocketlauncher_gold"
		);
	});

	test("a weapon TF2 never made in gold has none", () => {
		expect(goldWeapon(127)).toBeUndefined();
		expect(goldWeapon(10)).toBeUndefined();
	});

	test("an Australium has its twin's number in the game, others their own", () => {
		expect(gameDefindex({ australium: true, defindex: 18 })).toBe(205);
		expect(gameDefindex({ defindex: 18 })).toBe(18);
		expect(gameDefindex({ australium: true, defindex: 127 })).toBe(127);
	});

	test("each is one weapon, and none is gold by itself", () => {
		expect(GOLD_WEAPONS).toHaveLength(19);
		for (const { defindex } of GOLD_WEAPONS) {
			expect(goldWeapon(defindex)?.defindex).toBe(defindex);
			expect(ALWAYS_GOLD).not.toContain(defindex);
		}
	});
});

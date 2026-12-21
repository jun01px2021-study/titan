/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import { itemLine, tierProgress } from "./weekly-playtime-model";

const tier = (hours: number, claimed = false) => ({ claimed, hours });

describe("tierProgress", () => {
	test("shows hours toward the tier, rounded down to one decimal", () => {
		expect(tierProgress(tier(10), 4.27)).toEqual({
			percent: 43,
			text: "4.2 / 10 h",
		});
		expect(tierProgress(tier(25), 0)).toEqual({ percent: 0, text: "0 / 25 h" });
	});

	test("stops at the tier and never goes below zero", () => {
		expect(tierProgress(tier(10), 31)).toEqual({
			percent: 100,
			text: "10 / 10 h",
		});
		expect(tierProgress(tier(10), -2).percent).toBe(0);
	});

	test("a claimed tier is full even once the rolling week drops", () => {
		expect(tierProgress(tier(50, true), 12)).toEqual({
			percent: 100,
			text: "50 / 50 h",
		});
	});
});

describe("itemLine", () => {
	test("item lines show a count above one", () => {
		expect(itemLine({ name: "Supply Drop Fragment", qty: 5 })).toBe(
			"5x Supply Drop Fragment"
		);
		expect(itemLine({ name: "Epic Chest", qty: 1 })).toBe("Epic Chest");
	});
});

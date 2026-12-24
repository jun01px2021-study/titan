/// <reference types="bun" />
// The weapons with random stats on a chest's odds page (#1838): the chance,
// the tiers with their real chance per opening, and the possible stats.
import { describe, expect, test } from "bun:test";
import type { ChestRandomWeapon } from "@hype/contracts/chest-contents";
import { renderToStaticMarkup } from "react-dom/server";

import { goodStatsText, PaintedOdds, RandomWeaponOdds } from "./chest-contents";

const ODDS: ChestRandomWeapon = {
	badChancePct: 50,
	chancePct: 8,
	stats: [
		{
			good: true,
			key: "damage",
			special: false,
			text: "+5% to +20% damage bonus",
		},
		{ good: true, key: "mark", special: true, text: "Marks for death" },
		{ good: false, key: "badClip", special: false, text: "-10% clip size" },
	],
	tiers: [
		{ chancePct: 80, goodStats: { max: 2, min: 1 }, tier: "base" },
		{ chancePct: 18, goodStats: { max: 3, min: 2 }, tier: "mythic" },
		{ chancePct: 2, goodStats: { max: 4, min: 4 }, tier: "exotic" },
	],
	weapons: 130,
};

describe("PaintedOdds", () => {
	test("says what can come out painted, how often, and that the Shop has none", () => {
		const html = renderToStaticMarkup(<PaintedOdds chancePct={5} />);
		expect(html).toContain("name tag, title, trail or backbling");
		expect(html).toContain("5% chance");
		expect(html).toContain("The Shop never sells a painted item.");
	});
});

describe("RandomWeaponOdds", () => {
	test("shows the chance, the tiers and every stat", () => {
		const html = renderToStaticMarkup(<RandomWeaponOdds odds={ODDS} />);
		for (const text of [
			"8% chance of a weapon with random stats",
			"6.4%",
			"1.4%",
			"0.16%",
			"1 to 2 good stats",
			"4 good stats, one of them special",
			"+5% to +20% damage bonus",
			"Special, Exotic only",
			"Marks for death",
			"-10% clip size",
			"Any of 130 TF2 weapons",
		]) {
			expect(html).toContain(text);
		}
	});

	test("counts good stats in words", () => {
		expect(goodStatsText({ max: 1, min: 1 })).toBe("1 good stat");
		expect(goodStatsText({ max: 3, min: 2 })).toBe("2 to 3 good stats");
	});
});

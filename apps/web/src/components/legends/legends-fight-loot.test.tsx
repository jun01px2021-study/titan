/// <reference types="bun" />
// The loot by damage place before a legend falls (#1779): the amounts of the
// legend on the stage, and the viewer's own place. Every name is made up.
import { describe, expect, test } from "bun:test";
import type { Legend } from "@hype/contracts/legends-hunt";

import {
	allSwitches,
	renderWithSwitches,
} from "@/lib/testing/render-with-switches";

import { LootPlaces } from "./legends-fight-loot";
import type { LegendYou } from "./legends-me";

const legend = (slot: number): Legend => ({
	art: null,
	beatenAt: null,
	className: "heavy",
	finalBlow: null,
	health: 1_000_000,
	maxHealth: 5_000_000,
	name: "Legend One",
	numeral: "I",
	power: "",
	slot,
	status: "awake",
	team: "red",
	top: [],
	wakesAt: "2026-12-20T12:00:00.000Z",
	weapons: [],
});

const you = (damage: number, rank: number | null): LegendYou => ({
	bannerEarned: false,
	damage,
	finalBlow: false,
	rank,
	slot: 1,
});

const render = (slot: number, mine?: LegendYou) =>
	renderWithSwitches(
		<LootPlaces legend={legend(slot)} you={mine} />,
		allSwitches(true)
	);

describe("LootPlaces", () => {
	test("the first legend's amounts, chests and rolls by place", () => {
		const html = render(1);
		for (const text of [
			"$500",
			"Legendary Chest",
			"3 random items or chests, one an Epic item or better",
			"#2 and #3",
			"$300",
			"2 random items or chests, one a Rare item or better",
			"#4 to #10",
			"$150",
			"$75",
			"at least 1,000 damage",
		]) {
			expect(html).toContain(text);
		}
		expect(html).not.toContain("aria-current");
		expect(html).not.toContain("rotl-loot-you");
	});

	test("a later legend pays more", () => {
		const html = render(7);
		expect(html).toContain("$1,250");
		expect(html).toContain("$187.50");
	});

	test("the viewer's place is lit, with what it pays now", () => {
		const third = render(1, you(90_000, 3));
		expect(third.match(/aria-current/gu)).toHaveLength(1);
		expect(third).toContain("You are #3 now");
		const twelfth = render(1, you(45_000, 12));
		expect(twelfth.match(/aria-current/gu)).toHaveLength(1);
		expect(twelfth).toContain("$19");
	});

	test("under the smallest damage it says how much is missing", () => {
		const html = render(1, you(400, 60));
		expect(html).toContain("Deal 600 more damage");
		expect(html).not.toContain("aria-current");
	});
});

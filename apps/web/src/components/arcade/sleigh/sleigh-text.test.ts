import { describe, expect, test } from "bun:test";
import { newSleighGame } from "@hype/contracts/sleigh-engine";
import { SLEIGH } from "@hype/contracts/sleigh-rules";

import { hintOf, hudOf, placeText, popOf, sameHud } from "./sleigh-text";

const NOTHING = { coal: false, drop: false, steer: false };

describe("the numbers over the picture", () => {
	test("a new run has three hearts, ten presents and no combo", () => {
		expect(hudOf(newSleighGame(7))).toEqual({
			boost: 0,
			done: 0,
			hearts: SLEIGH.hearts,
			presents: SLEIGH.presents.first,
			score: 0,
			shield: false,
			star: 0,
			times: 1,
		});
	});

	test("the page is drawn again only when a number changed", () => {
		const game = newSleighGame(7);
		const before = hudOf(game);
		expect(sameHud(before, hudOf(game))).toBe(true);
		game.presents -= 1;
		expect(sameHud(before, hudOf(game))).toBe(false);
	});
});

test("a line says what happened, with the points in full", () => {
	expect(
		popOf({
			grade: "perfect",
			item: 1,
			kind: "land",
			load: "present",
			points: 12_250,
			x: 0,
			z: 0,
		})
	).toEqual({ text: "Perfect! +12,250", tone: "great" });
	expect(popOf({ kind: "drop", load: "present" })).toBeNull();
});

test("a first run is told one thing at a time", () => {
	const game = newSleighGame(7);
	expect(hintOf(game, NOTHING)).toBe("steer");
	expect(hintOf(game, { ...NOTHING, steer: true })).toBe("drop");
	expect(hintOf(game, { coal: true, drop: true, steer: true })).toBeNull();
});

test("a saved run says where it stands", () => {
	const result = (place: { season: number | null; today: number | null }) =>
		placeText({ place } as Parameters<typeof placeText>[0]);
	expect(result({ season: 1204, today: 3 })).toBe(
		"#3 today and #1,204 this December"
	);
	expect(result({ season: null, today: null })).toBeNull();
});

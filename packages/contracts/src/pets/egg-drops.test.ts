/** Found pet eggs (#2001): the chances add up, and harder play gives rarer eggs. */
import { describe, expect, test } from "bun:test";

import {
	EGG_DROPS,
	EGG_SOURCE_WORDS,
	EGG_SOURCES,
	type EggSource,
	eggOneIn,
	eggsOf,
	expectedEggs,
} from "./egg-drops";
import { PET_EGG_KEYS } from "./eggs";

/** The share of eggs that are Epic or better, out of 1000. */
const great = (source: EggSource) => {
	const { epic, legendary, mythic } = EGG_DROPS[source].weights;
	return epic + legendary + mythic;
};

describe("egg drops", () => {
	test.each([...EGG_SOURCES])("the weights of %s add up", (source) => {
		const { oneIn, weights } = EGG_DROPS[source];
		expect(Object.values(weights).reduce((sum, w) => sum + w, 0)).toBe(1000);
		expect(oneIn).toBeGreaterThan(1);
		expect(EGG_SOURCE_WORDS[source].title).not.toBe("");
	});

	test("every egg is found somewhere, a better one never more often", () => {
		for (const key of PET_EGG_KEYS) {
			expect(
				EGG_SOURCES.some((source) => eggOneIn(source, key) !== null),
				key
			).toBe(true);
		}
		const { weights } = EGG_DROPS.play;
		const found = PET_EGG_KEYS.map((key) => weights[key]);
		expect(found).toEqual(found.toSorted((a, b) => b - a));
	});

	test("harder things give rarer eggs", () => {
		const order: EggSource[] = [
			"play",
			"container",
			"mission",
			"specialRobot",
			"legendRobot",
			"legendDefeat",
		];
		const shares = order.map(great);
		expect(shares).toEqual(shares.toSorted((a, b) => a - b));
		expect(new Set(shares).size).toBe(shares.length);
	});

	test("the chance of one egg is what the site shows", () => {
		expect(eggOneIn("play", "common")).toBe(81);
		expect(eggOneIn("play", "mythic")).toBe(50_000);
		expect(eggOneIn("legendDefeat", "common")).toBeNull();
		expect(eggsOf("legendDefeat")).not.toContain("common");
	});

	test("two hours of play are about a quarter of an egg", () => {
		expect(expectedEggs({ play: 12 })).toBeCloseTo(0.24);
		expect(expectedEggs({})).toBe(0);
	});
});

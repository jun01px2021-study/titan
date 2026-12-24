import { describe, expect, test } from "bun:test";

import {
	bitesAt,
	catchesAt,
	FISHING_CATCH_IDS,
	FISHING_CATCHES,
	fishingCatch,
} from "./fishing-catches";
import {
	catchCents,
	FISHING_RULES,
	formatGrams,
	judgeStrike,
	reelOpenMs,
	rollGrams,
	rollPull,
	sellable,
	strikeWindow,
} from "./fishing-rules";

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const EM_DASH = /—/;

describe("the things in the pond", () => {
	test("24 of them, each named once", () => {
		expect(FISHING_CATCHES).toHaveLength(24);
		expect(new Set(FISHING_CATCH_IDS).size).toBe(24);
		expect(new Set(FISHING_CATCHES.map((c) => c.name)).size).toBe(24);
	});

	test("ranges go up, and rarer things sell for more", () => {
		for (const { about, cents, grams } of FISHING_CATCHES) {
			expect(grams[1]).toBeGreaterThan(grams[0]);
			expect(cents[1]).toBeGreaterThan(cents[0]);
			expect(about).not.toMatch(EM_DASH);
		}
		const least = (rarity: string) =>
			Math.min(
				...FISHING_CATCHES.filter((c) => c.rarity === rarity).map(
					(c) => c.cents[0]
				)
			);
		expect(least("uncommon")).toBeGreaterThan(least("common"));
		expect(least("rare")).toBeGreaterThan(least("uncommon"));
		expect(least("legendary")).toBeGreaterThan(least("rare"));
	});

	test("only rare and legendary things keep hours, and every hour has one", () => {
		for (const thing of FISHING_CATCHES) {
			const timed = "hours" in thing;
			expect(timed).toBe(
				thing.rarity === "rare" || thing.rarity === "legendary"
			);
		}
		for (const hour of HOURS) {
			expect(catchesAt(hour).some((c) => c.hours)).toBe(true);
			expect(catchesAt(hour).length).toBeGreaterThan(16);
		}
	});

	test("hours may pass midnight", () => {
		const crab = fishingCatch("spycrab");
		expect(HOURS.filter((hour) => bitesAt(crab, hour))).toEqual([
			0, 1, 2, 21, 22, 23,
		]);
		const gator = fishingCatch("gator");
		expect(bitesAt(gator, 23)).toBe(true);
		expect(bitesAt(gator, 0)).toBe(false);
	});
});

describe("weight and price", () => {
	test("rolls stay in the range and lean to the light side", () => {
		for (const thing of FISHING_CATCHES) {
			expect(rollGrams(thing, 0, 0.99)).toBe(thing.grams[0]);
			expect(rollGrams(thing, 0.9999, 0.9999)).toBeLessThanOrEqual(
				thing.grams[1]
			);
			expect(rollGrams(thing, 0.5, 0.5)).toBeLessThan(
				(thing.grams[0] + thing.grams[1]) / 2
			);
		}
	});

	test("the price follows the weight, in whole cents", () => {
		for (const thing of FISHING_CATCHES) {
			expect(catchCents(thing, thing.grams[0])).toBe(thing.cents[0]);
			expect(catchCents(thing, thing.grams[1])).toBe(thing.cents[1]);
			expect(Number.isInteger(catchCents(thing, thing.grams[0] + 7))).toBe(
				true
			);
		}
	});

	test("a cast pays about 15 cents at most, whatever the hour", () => {
		for (const hour of HOURS) {
			const things = catchesAt(hour);
			const odds = things.reduce((sum, c) => sum + c.odds, 0);
			// the mean of the product of two rolls is a quarter
			const mean = things.reduce(
				(sum, c) =>
					sum + (c.odds / odds) * (c.cents[0] + (c.cents[1] - c.cents[0]) / 4),
				0
			);
			expect(mean).toBeLessThan(15);
			expect(mean).toBeGreaterThan(7);
		}
	});

	test("the pull never gives the catch away", () => {
		for (const thing of FISHING_CATCHES) {
			const pulls = [0, 0.5, 0.999].map((roll) => rollPull(thing, roll));
			for (const pull of pulls) {
				expect(pull).toBeGreaterThanOrEqual(1);
				expect(pull).toBeLessThanOrEqual(5);
				expect(Math.abs(pull - thing.pull)).toBeLessThanOrEqual(1);
			}
		}
		// the strongest pull is not only the legendary ones
		expect(rollPull(fishingCatch("spycrab"), 0.999)).toBe(5);
	});

	test("weights read well", () => {
		expect(formatGrams(340)).toBe("340 g");
		expect(formatGrams(2450)).toBe("2.45 kg");
		expect(formatGrams(6000)).toBe("6 kg");
		expect(formatGrams(118_400)).toBe("118 kg");
	});
});

describe("the strike", () => {
	const BITE = 10_000;

	test("before the bite is early, and so is a guess", () => {
		expect(judgeStrike(BITE, BITE - 1, false)).toBe("early");
		expect(judgeStrike(BITE, BITE + 99, false)).toBe("early");
		expect(judgeStrike(BITE, BITE + 100, false)).toBe("hooked");
	});

	test("after the window is late; a calm line waits longer", () => {
		const { strikeMs } = FISHING_RULES;
		expect(judgeStrike(BITE, BITE + strikeMs, false)).toBe("hooked");
		expect(judgeStrike(BITE, BITE + strikeMs + 1, false)).toBe("late");
		expect(judgeStrike(BITE, BITE + strikeMs + 1, true)).toBe("hooked");
		expect(judgeStrike(BITE, BITE + strikeWindow(true) + 1, true)).toBe("late");
	});

	test("a hooked line does not stay open for ever", () => {
		expect(reelOpenMs(false)).toBe(24_000 + FISHING_RULES.reelLateMs);
		expect(reelOpenMs(true)).toBeGreaterThan(reelOpenMs(false));
	});
});

describe("what the weekly limit still takes", () => {
	const basket = [
		{ cents: 5, id: "a" },
		{ cents: 90, id: "b" },
		{ cents: 20, id: "c" },
	];

	test("the dearest first, and smaller ones fill the gap", () => {
		expect(sellable(basket, 1000).cents).toBe(115);
		expect(sellable(basket, 96).items.map((i) => i.id)).toEqual(["b", "a"]);
		expect(sellable(basket, 4)).toEqual({ cents: 0, items: [] });
	});
});

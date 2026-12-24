import { describe, expect, test } from "bun:test";
import { FISHING_CATCHES, fishingCatch } from "@hype/contracts/fishing-catches";
import { reelStart } from "@hype/contracts/fishing-reel";

import {
	bookRows,
	hoursText,
	lineShape,
	pondLight,
	reelCue,
	sellPlan,
} from "./fishing-text";

const NOON = Date.parse("2026-12-25T12:00:00.000Z");
const at = (hour: number) => Date.UTC(2026, 11, 25, hour, 30);

describe("the pond's clock", () => {
	test("has a light for every hour", () => {
		expect([0, 4, 5, 7, 8, 16, 17, 20, 21, 23].map((h) => pondLight(at(h))))
			// biome-ignore format: two hours of each light
			.toEqual([
			"night",
			"night",
			"dawn",
			"dawn",
			"day",
			"day",
			"dusk",
			"dusk",
			"night",
			"night",
		]);
	});

	test("says the hours in the player's own zone", () => {
		const intel = fishingCatch("intel");
		expect(hoursText(intel, NOON, "UTC")).toBe("10 AM to 4 PM");
		expect(hoursText(intel, NOON, "Asia/Singapore")).toBe("6 PM to 12 AM");
		expect(hoursText(intel, NOON, "Asia/Kolkata")).toBe("3:30 PM to 9:30 PM");
		expect(hoursText(fishingCatch("boot"), NOON, "UTC")).toBe("All day");
	});
});

describe("the fight on the page", () => {
	const fight = reelStart();

	test("says what to do", () => {
		expect(reelCue(fight).tone).toBe("good");
		expect(reelCue({ ...fight, running: true }).tone).toBe("run");
		expect(reelCue({ ...fight, tension: 90 }).tone).toBe("tight");
		expect(reelCue({ ...fight, running: true, tension: 4 }).tone).toBe("slack");
	});

	test("brings the float to the dock, and keeps it on the water", () => {
		const far = lineShape({ line: 130, tension: 35 }).float;
		const near = lineShape({ line: 0, tension: 35 }).float;
		expect(near.y).toBeGreaterThan(far.y);
		expect(far.y).toBeGreaterThan(42);
		expect(lineShape({ line: 500, tension: 35 }).float).toEqual(far);
	});
});

describe("book and basket", () => {
	test("the book has a page for everything in the pond", () => {
		const rows = bookRows([
			{ best: 900, catchId: "boot", count: 2, firstAt: "2026-12-25T12:00:00Z" },
		]);
		expect(rows).toHaveLength(FISHING_CATCHES.length);
		expect(rows.filter(({ record }) => record).map(({ id }) => id)).toEqual([
			"boot",
		]);
	});

	test("near the weekly limit only what fits is sold", () => {
		const basket = [
			{ catchId: "boot" as const, cents: 5, grams: 700, id: "a" },
			{ catchId: "duck" as const, cents: 20, grams: 300, id: "b" },
		];
		const week = { capCents: 100, resetsAt: "2026-12-28T00:00:00.000Z" };
		const all = sellPlan({ basket, week: { ...week, paidCents: 0 } });
		expect([all.cents, all.waits]).toEqual([25, false]);
		const some = sellPlan({ basket, week: { ...week, paidCents: 90 } });
		expect([some.cents, some.waits]).toEqual([5, true]);
		expect([...some.fits]).toEqual(["a"]);
	});
});

/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import {
	CRASH_MIN_AUTO,
	CRASH_START,
	CRASH_TABLES,
	CRASH_TOP,
	crashLimitError,
	crashLimits,
	crashMultiplierAt,
	crashPayout,
	crashPoint,
	crashText,
	crashTimeOf,
} from "./crash-rules";
import { ROULETTE_LIMITS } from "./roulette-rules";

describe("the crash point", () => {
	test("stays between 1.00x and 100.00x", () => {
		expect(crashPoint(0)).toBe(CRASH_START);
		expect(crashPoint(0.02)).toBe(CRASH_START);
		expect(crashPoint(0.9999)).toBe(CRASH_TOP);
		expect(crashPoint(1 - 2 ** -52)).toBe(CRASH_TOP);
	});

	test("is about 1.94x in the middle", () => {
		// 3600 / (37 * 0.5) = 194.59
		expect(crashPoint(0.5)).toBe(194);
	});

	test("never falls when the draw rises", () => {
		let last = 0;
		for (let i = 0; i < 1000; i += 1) {
			const point = crashPoint(i / 1000);
			expect(point).toBeGreaterThanOrEqual(last);
			last = point;
		}
	});

	test("leaves the table 1/37 of every bet, at every target", () => {
		// Draws spread evenly: the share that reaches a target, times the target.
		const draws = 100_000;
		const points = Array.from({ length: draws }, (_, i) =>
			crashPoint((i + 0.5) / draws)
		);
		for (const target of [CRASH_MIN_AUTO, 150, 200, 500, 1000, CRASH_TOP]) {
			const reached = points.filter((point) => point >= target).length;
			const back = ((reached / draws) * target) / 100;
			expect(Math.abs(back - 36 / 37)).toBeLessThan(0.002);
		}
	});
});

describe("the climb", () => {
	test("starts at 1.00x and stops at 100.00x", () => {
		expect(crashMultiplierAt(-5000)).toBe(CRASH_START);
		expect(crashMultiplierAt(0)).toBe(CRASH_START);
		expect(crashMultiplierAt(1000)).toBe(108);
		expect(crashMultiplierAt(3_600_000)).toBe(CRASH_TOP);
	});

	test("a multiplier shows from its own time on, and not a moment before", () => {
		expect(crashTimeOf(CRASH_START)).toBe(0);
		for (let target = CRASH_MIN_AUTO; target <= CRASH_TOP; target += 1) {
			const ms = crashTimeOf(target);
			if (
				crashMultiplierAt(ms) < target ||
				crashMultiplierAt(ms - 1) >= target
			) {
				throw new Error(`${target} is not reached first at ${ms} ms`);
			}
		}
	});

	test("100.00x takes about a minute", () => {
		expect(crashTimeOf(CRASH_TOP)).toBeGreaterThan(59_000);
		expect(crashTimeOf(CRASH_TOP)).toBeLessThan(61_000);
	});
});

describe("bets", () => {
	test("pay whole coins, rounded down", () => {
		expect(crashPayout(100, 231)).toBe(231);
		expect(crashPayout(1, 199)).toBe(1);
		expect(crashPayout(3, 150)).toBe(4);
		expect(crashPayout(50, CRASH_START)).toBe(50);
	});

	test("have the limits of a roulette bet", () => {
		for (const table of CRASH_TABLES) {
			const { max, min } = crashLimits(table);
			expect({ max, min }).toEqual({
				max: ROULETTE_LIMITS[table].max,
				min: ROULETTE_LIMITS[table].min,
			});
			expect(crashLimitError(table, min)).toBeNull();
			expect(crashLimitError(table, max)).toBeNull();
			expect(crashLimitError(table, min - 1)).toContain("smallest");
			expect(crashLimitError(table, max + 1)).toContain("most");
		}
	});

	test("a multiplier is written with two digits", () => {
		expect(crashText(100)).toBe("1.00x");
		expect(crashText(231)).toBe("2.31x");
		expect(crashText(CRASH_TOP)).toBe("100.00x");
	});
});

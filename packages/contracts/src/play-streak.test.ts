// The play streak rule (#859): a missed day takes one day off, not the lot.
//   cd packages/contracts && bun test src/play-streak.test.ts
import { describe, expect, test } from "bun:test";

import { dateDayNumber, dayNumber, playStreak } from "./play-streak";

const TODAY = dateDayNumber("2026-12-21");
/** Day numbers of the days `ago` before today (0 = today). */
const ago = (...days: number[]) => days.map((n) => TODAY - n);
/** Every day from `from` days ago to `to` days ago. */
const run = (from: number, to: number) =>
	Array.from({ length: from - to + 1 }, (_, i) => TODAY - from + i);

describe("playStreak", () => {
	test("days in a row count one each, ending today", () => {
		expect(playStreak(run(9, 0), TODAY)).toEqual({ best: 10, current: 10 });
	});

	test("today still empty is no miss", () => {
		expect(playStreak(run(10, 1), TODAY).current).toBe(10);
	});

	test("one missed day takes one day off, then play goes on from there", () => {
		// 10 days, a miss yesterday, today still empty: 9.
		expect(playStreak(run(11, 2), TODAY).current).toBe(9);
		// 10 days, one missed day, then 3 more days: 9 + 3.
		expect(playStreak([...run(13, 4), ...run(2, 0)], TODAY)).toEqual({
			best: 12,
			current: 12,
		});
	});

	test("each missed day takes one more day off", () => {
		// 10 days, then 3 missed days before today: 7.
		expect(playStreak(run(13, 4), TODAY).current).toBe(7);
		// Gaps in the middle add up too: 5, miss 2 (3), 4 more (7), miss 1 (6),
		// then yesterday (7).
		expect(playStreak([...run(13, 9), ...run(6, 3), ...ago(1)], TODAY)).toEqual(
			{ best: 7, current: 7 }
		);
	});

	test("never below 0, and play after that starts at 1", () => {
		expect(playStreak(run(20, 18), TODAY).current).toBe(0);
		// 2 days, 11 missed (0), then today: 1.
		expect(playStreak([...run(13, 12), ...ago(0)], TODAY)).toEqual({
			best: 2,
			current: 1,
		});
	});

	test("no play, repeats and future days", () => {
		expect(playStreak([], TODAY)).toEqual({ best: 0, current: 0 });
		expect(playStreak([...ago(1, 1, 0, 0), TODAY + 3], TODAY).current).toBe(2);
		// Any order.
		expect(playStreak(ago(0, 2, 1), TODAY).current).toBe(3);
	});

	test("day numbers from dates and times agree", () => {
		expect(dayNumber(Date.parse("2026-12-21T23:59:59Z"))).toBe(TODAY);
		expect(dayNumber(Date.parse("2026-12-22T00:00:00Z"))).toBe(TODAY + 1);
	});
});

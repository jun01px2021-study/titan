/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import type { EventItem } from "./types";
import {
	formatDate,
	formatEventRange,
	formatLongDay,
	formatShortDay,
	onDay,
	whenLines,
} from "./utils";

/** Midnight at the start of a December day, on the clock of this machine. */
const midnight = (day: number) => new Date(2026, 11, day);
const event = (start: Date, end: Date | null, allDay = false) =>
	({
		allDay,
		endAt: end?.toISOString() ?? null,
		startAt: start.toISOString(),
	}) as EventItem;
const daysOf = (e: EventItem) =>
	[24, 25, 26, 27, 28, 29].filter((day) => onDay(e, midnight(day)));

describe("onDay", () => {
	test("an event that ends at midnight is not on the day that starts then", () => {
		expect(daysOf(event(midnight(25), midnight(28)))).toEqual([25, 26, 27]);
	});

	test("an event that ends after midnight is on that day too", () => {
		expect(daysOf(event(midnight(25), new Date(2026, 11, 28, 1)))).toEqual([
			25, 26, 27, 28,
		]);
	});

	test("an event with no end is on the day it starts, also at midnight", () => {
		expect(daysOf(event(midnight(26), null))).toEqual([26]);
		expect(daysOf(event(midnight(26), null, true))).toEqual([26]);
	});
});

describe("whole days", () => {
	test("the last day shown is the last day of the event", () => {
		const e = event(midnight(25), midnight(28));
		expect(formatEventRange(e)).toBe(
			`${formatDate(midnight(25))} → ${formatDate(midnight(27))}`
		);
		expect(whenLines(e).day).toBe(
			`${formatShortDay(midnight(25))} to ${formatShortDay(midnight(27))}`
		);
	});

	test("one whole day is said once", () => {
		const e = event(midnight(25), midnight(26));
		expect(formatEventRange(e)).toBe(formatDate(midnight(25)));
		expect(whenLines(e)).toEqual({
			day: formatLongDay(midnight(25)),
			hours: "All day",
		});
	});
});

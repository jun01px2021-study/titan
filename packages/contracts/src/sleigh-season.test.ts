import { describe, expect, test } from "bun:test";

import {
	acceptSleighDay,
	isSleighOpen,
	sleighDay,
	sleighDaySeed,
	sleighSeason,
	sleighYears,
} from "./sleigh-season";

const at = (text: string) => new Date(`${text}Z`);

describe("the December window", () => {
	test("closed on 30 November, open from 1 December", () => {
		expect(isSleighOpen(at("2027-11-30T23:59:59.999"))).toBe(false);
		expect(isSleighOpen(at("2027-12-01T00:00:00"))).toBe(true);
	});

	test("open to the end of 31 December, closed on 1 January", () => {
		expect(isSleighOpen(at("2026-12-31T23:59:59.999"))).toBe(true);
		expect(isSleighOpen(at("2027-01-01T00:00:00"))).toBe(false);
	});

	test("the season knows its year and its ends", () => {
		expect(sleighSeason(at("2026-12-25T12:00:00"))).toEqual({
			closesAt: at("2027-01-01T00:00:00"),
			open: true,
			opensAt: at("2026-12-01T00:00:00"),
			year: 2026,
		});
		// Between two seasons: last December's boards, next December's date.
		expect(sleighSeason(at("2027-06-15T00:00:00"))).toEqual({
			closesAt: at("2027-01-01T00:00:00"),
			open: false,
			opensAt: at("2027-12-01T00:00:00"),
			year: 2026,
		});
	});

	test("next December opens by itself with a year of its own", () => {
		expect(sleighSeason(at("2027-12-01T00:00:00"))).toMatchObject({
			open: true,
			year: 2027,
		});
		expect(sleighYears(at("2027-12-01T00:00:00"))).toEqual([2027, 2026]);
		expect(sleighYears(at("2027-11-30T00:00:00"))).toEqual([2026]);
	});
});

describe("the route of a day", () => {
	test("the same for everyone, another one tomorrow", () => {
		const today = sleighDay(at("2026-12-25T00:00:00"));
		expect(sleighDay(at("2026-12-25T23:59:59"))).toBe(today);
		expect(sleighDay(at("2026-12-26T00:00:00"))).toBe(today + 1);
		expect(sleighDaySeed(today)).toBe(sleighDaySeed(today));
		expect(sleighDaySeed(today + 1)).not.toBe(sleighDaySeed(today));
	});

	test("yesterday's can start for five minutes after midnight", () => {
		const day = sleighDay(at("2026-12-25T12:00:00"));
		expect(acceptSleighDay(day, at("2026-12-25T12:00:00"))).toBe(day);
		expect(acceptSleighDay(day, at("2026-12-26T00:04:59"))).toBe(day);
		expect(acceptSleighDay(day, at("2026-12-26T00:05:01"))).toBeNull();
		expect(acceptSleighDay(day + 1, at("2026-12-25T12:00:00"))).toBeNull();
	});
});

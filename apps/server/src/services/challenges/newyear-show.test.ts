// The hours in which the New Year show contract counts (#1684).
import { expect, test } from "bun:test";

import { NEWYEAR_SHOW } from "./mode-modules";
import { countsAtTime, isNewYearShowTime } from "./newyear-show";

const at = (time: string) => isNewYearShowTime(new Date(time));

test("the 27 midnights, from UTC+14 to UTC-12", () => {
	expect(at("2026-12-31T09:59:59Z")).toBe(false);
	expect(at("2026-12-31T10:00:00Z")).toBe(true);
	// Singapore.
	expect(at("2026-12-31T16:05:00Z")).toBe(true);
	expect(at("2027-01-01T12:00:00Z")).toBe(true);
	expect(at("2027-01-01T12:14:59Z")).toBe(true);
	expect(at("2027-01-01T13:00:00Z")).toBe(false);
	const first = Date.UTC(2026, 11, 30);
	const hours = Array.from(
		{ length: 96 },
		(_, i) => new Date(first + i * 3_600_000)
	);
	expect(hours.filter(isNewYearShowTime)).toHaveLength(27);
});

test("only the first quarter of the hour", () => {
	expect(at("2026-12-31T16:14:59Z")).toBe(true);
	expect(at("2026-12-31T16:15:00Z")).toBe(false);
	expect(at("2026-12-31T16:59:59Z")).toBe(false);
});

test("any other day is no show, other years are", () => {
	expect(at("2026-12-24T16:00:00Z")).toBe(false);
	expect(at("2027-01-03T10:00:00Z")).toBe(false);
	expect(at("2027-12-31T10:00:00Z")).toBe(true);
});

test("every other objective counts at any time", () => {
	const noon = new Date("2026-12-24T12:00:00Z");
	expect(countsAtTime("kill", noon)).toBe(true);
	expect(countsAtTime(NEWYEAR_SHOW, noon)).toBe(false);
});

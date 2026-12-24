import { expect, test } from "bun:test";

import {
	dueNow,
	lastWeekendOf,
	nextWeekend,
	sessionsOf,
	startOf,
} from "./dates";

test("the weekend ends on the last Sunday of the year", () => {
	expect(
		[2026, 2027, 2028, 2029, 2030, 2031, 2032, 2033].map(lastWeekendOf)
	).toEqual([
		"2026-12-25",
		"2027-12-24",
		"2028-12-29", // 31 December 2028 is a Sunday
		"2029-12-28",
		"2030-12-27",
		"2031-12-26",
		"2032-12-24",
		"2033-12-23", // the earliest it can be
	]);
	for (let year = 2027; year < 2100; year += 1) {
		const sessions = sessionsOf(lastWeekendOf(year));
		const last = sessions.at(-1)?.startAt as Date;
		expect(sessions[0]?.startAt.getUTCDay()).toBe(5);
		expect(last.getUTCDay()).toBe(0);
		expect(last.getUTCFullYear()).toBe(year);
		expect(last.getUTCDate()).toBeGreaterThan(24);
	}
});

test("six sessions of one hour, two a day", () => {
	const sessions = sessionsOf("2027-12-24");
	expect(sessions.map(({ startAt }) => startAt.toISOString())).toEqual([
		"2027-12-24T12:00:00.000Z",
		"2027-12-24T20:00:00.000Z",
		"2027-12-25T12:00:00.000Z",
		"2027-12-25T20:00:00.000Z",
		"2027-12-26T12:00:00.000Z",
		"2027-12-26T20:00:00.000Z",
	]);
	for (const { endAt, startAt } of sessions) {
		expect(endAt.getTime() - startAt.getTime()).toBe(3_600_000);
	}
	expect(startOf("2027-12-24")).toEqual(sessions[0]?.startAt as Date);
});

test("added from 1 December until it begins, first in 2027", () => {
	const at = (iso: string) => dueNow(new Date(iso));
	expect(at("2026-12-25T01:00:00Z")).toBeNull();
	expect(at("2027-11-30T23:59:59Z")).toBeNull();
	expect(at("2027-12-01T00:00:00Z")).toBe("2027-12-24");
	expect(at("2027-12-24T11:59:59Z")).toBe("2027-12-24");
	expect(at("2027-12-24T12:00:00Z")).toBeNull();
	expect(at("2028-01-02T00:00:00Z")).toBeNull();
});

test("staff see the next weekend of the calendar", () => {
	expect(nextWeekend(new Date("2026-12-25T01:00:00Z"))).toEqual({
		addedOn: "2027-12-01",
		day: "2027-12-24",
	});
	expect(nextWeekend(new Date("2027-12-24T12:00:00Z"))).toEqual({
		addedOn: "2028-12-01",
		day: "2028-12-29",
	});
});

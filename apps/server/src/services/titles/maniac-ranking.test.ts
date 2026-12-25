// Who is a maniac (#779), from day buckets alone: the minimum that grows with
// the recorded days, the top list, the fewest holders and the grace.
import { describe, expect, test } from "bun:test";
import { MANIAC_DEFAULTS, type ManiacSettings } from "@hype/contracts/maniac";

import {
	maniacStandings,
	type PlayRow,
	rankWindow,
	recordedDaysOf,
	winnersOf,
} from "./maniac-ranking";
import { addDays } from "./periods";

const LAST = "2026-12-20";
const SETTINGS: ManiacSettings = { ...MANIAC_DEFAULTS, enabled: true };

const played = (
	steamId: string,
	minutes: number,
	{ as = "scout", day = LAST, mode = "mvm" } = {}
): PlayRow => ({
	classes: { [as]: minutes * 60 },
	day,
	modes: { [mode]: minutes * 60 },
	steamId,
});

/** `minutes` on each of the `days` days up to `last`. */
const daily = (
	steamId: string,
	minutes: number,
	days: number,
	last = LAST
): PlayRow[] =>
	Array.from({ length: days }, (_, i) =>
		played(steamId, minutes, { day: addDays(last, -i) })
	);

const rank = (rows: PlayRow[], last = LAST, settings = SETTINGS) =>
	rankWindow(rows, recordedDaysOf(rows), last, settings);
const idsOf = (rows: PlayRow[], title: string) =>
	rank(rows)
		.qualified.get(title)
		?.map((p) => p.steamId);

describe("the minimum", () => {
	test("is 20 minutes for each recorded day, 10 hours once 30 are", () => {
		const five = rank(daily("a", 60, 5));
		expect(five.recordedDays).toBe(5);
		expect(five.minimumSeconds).toBe(100 * 60);
		const month = rank(daily("a", 60, 40));
		expect(month.recordedDays).toBe(30);
		expect(month.minimumSeconds).toBe(10 * 3600);
	});

	test("days of others count, days nobody was active do not", () => {
		const rows = [
			played("a", 39),
			played("b", 40),
			played("c", 1, { day: addDays(LAST, -3) }),
			{ day: addDays(LAST, -5), steamId: "d" },
		];
		expect(rank(rows).minimumSeconds).toBe(40 * 60);
		expect(idsOf(rows, "mvm")).toEqual(["b"]);
	});

	test("days before and after the window do not count", () => {
		const rows = [
			played("a", 60),
			played("b", 500, { day: addDays(LAST, 1) }),
			played("c", 500, { day: addDays(LAST, -30) }),
		];
		expect(idsOf(rows, "titan")).toEqual(["a"]);
	});
});

describe("titles", () => {
	test("a second counts for its mode, its class and overall", () => {
		const rows = [
			played("a", 30, { as: "spy", mode: "zombie-mod" }),
			played("a", 30, { mode: "super-zombie-fortress" }),
		];
		const { qualified } = rank(rows);
		expect([...qualified.keys()].sort()).toEqual([
			"scout",
			"spy",
			"titan",
			"zombie",
		]);
		expect(qualified.get("zombie")).toEqual([{ seconds: 3600, steamId: "a" }]);
		expect(qualified.get("titan")).toEqual([{ seconds: 3600, steamId: "a" }]);
	});

	test("a holiday mode counts for the class and overall only", () => {
		const { qualified } = rank([played("a", 60, { mode: "winter" })]);
		expect([...qualified.keys()].sort()).toEqual(["scout", "titan"]);
	});

	test("the most active come first, and only the top of them", () => {
		const rows = Array.from({ length: 30 }, (_, i) =>
			played(`p${String(i).padStart(2, "0")}`, 60 + i)
		);
		const top = idsOf(rows, "mvm") ?? [];
		expect(top).toHaveLength(25);
		expect(top[0]).toBe("p29");
		expect(top.at(-1)).toBe("p05");
	});

	test("nobody gets a title fewer than three players reach", () => {
		const two = [played("a", 60), played("b", 60)];
		expect(winnersOf(rank(two), SETTINGS).size).toBe(0);
		const three = [...two, played("c", 60)];
		expect(winnersOf(rank(three), SETTINGS).get("mvm")).toEqual(
			new Set(["a", "b", "c"])
		);
	});
});

describe("the grace", () => {
	const others = ["b", "c", "d"].flatMap((id) => daily(id, 60, 30));
	const standings = (last: string, settings = SETTINGS) => {
		// A month of play that ended on LAST; the others keep playing.
		const later = ["b", "c", "d"].flatMap((id) =>
			daily(id, 60, 20, addDays(LAST, 20))
		);
		// One minute over ten hours: too little as soon as the first day of it
		// leaves the window.
		const rows = [
			...daily("a", 20, 29),
			played("a", 21, { day: addDays(LAST, -29) }),
			...others,
			...later,
		];
		return maniacStandings(rows, recordedDaysOf(rows), last, settings);
	};
	const has = (sets: Map<string, Set<string>>) => sets.get("mvm")?.has("a");

	test("a holder keeps it for seven days after they last qualified", () => {
		const now = standings(LAST);
		expect(has(now.winners)).toBe(true);
		expect(has(now.keep)).toBe(true);
		const next = standings(addDays(LAST, 1));
		expect(has(next.winners)).toBe(false);
		expect(has(next.keep)).toBe(true);
		expect(has(standings(addDays(LAST, 7)).keep)).toBe(true);
		expect(has(standings(addDays(LAST, 8)).keep)).toBe(false);
	});

	test("without grace it is gone at once", () => {
		const none = { ...SETTINGS, graceDays: 0 };
		expect(has(standings(addDays(LAST, 1), none).keep)).toBe(false);
	});
});

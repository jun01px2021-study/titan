// The rules of one day's totals (#2091).
//
// Run: bun test src/services/player-return/count.test.ts
import { describe, expect, test } from "bun:test";

import {
	countRows,
	type DayInput,
	type DayJoin,
	type DayPlay,
	type DayRow,
	dayPlayer,
	medianOf,
} from "./count";

const DAY = "2026-12-13";
const join = (steamId: string, patch: Partial<DayJoin> = {}): DayJoin => ({
	map: "mvm_decoy",
	server: "Hong Kong 1",
	serverId: "s1",
	steamId,
	...patch,
});
const play = (steamId: string, total: number, day = DAY, afk = 0): DayPlay => ({
	afk,
	day,
	steamId,
	total,
});

const count = (input: Partial<DayInput>): DayRow[] =>
	countRows({
		day: DAY,
		joins: [],
		known: new Set(),
		laterJoins: new Set(),
		modesOf: () => ["Mann vs. Machine"],
		plays: [],
		...input,
	});
/** The only row. */
const one = (input: Partial<DayInput>): DayRow => {
	const rows = count(input);
	expect(rows).toHaveLength(1);
	return rows[0] as DayRow;
};

describe("getting in and staying", () => {
	test("60 seconds is in, and 10 minutes without AFK is played", () => {
		const row = one({
			joins: ["a", "b", "c", "d", "e"].map((id) => join(id)),
			plays: [
				play("a", 59),
				play("b", 60),
				play("c", 700, DAY, 200),
				play("d", 600),
			],
		});
		expect(row).toMatchObject({ connected: 5, gotIn: 3, played10: 1 });
	});

	test("a player with two joins counts once, where they joined first", () => {
		const rows = count({
			joins: [join("a"), join("a", { serverId: "s2" }), join("a")],
			plays: [play("a", 900)],
		});
		expect(rows.map((row) => [row.serverId, row.connected])).toEqual([
			["s1", 1],
			["s2", 0],
		]);
	});

	test("a join on record makes a returning player", () => {
		const rows = count({ joins: [join("a"), join("b")], known: new Set("b") });
		expect(rows.map((row) => [row.segment, row.connected])).toEqual([
			["new", 1],
			["returning", 1],
		]);
	});
});

describe("coming back", () => {
	const later = (steamId: string, day: string) => dayPlayer(day, steamId);

	test("counts in the window of the first day back and the longer ones", () => {
		const row = one({
			joins: ["a", "b", "c", "d"].map((id) => join(id)),
			laterJoins: new Set([
				later("a", "2026-12-14"),
				later("b", "2026-12-16"),
				later("c", "2026-12-20"),
				later("d", "2026-12-21"),
			]),
			plays: [
				...["a", "b", "c", "d"].map((id) => play(id, 900)),
				play("a", 60, "2026-12-14"),
				play("b", 60, "2026-12-16"),
				play("c", 60, "2026-12-20"),
				play("d", 60, "2026-12-21"),
			],
		});
		expect(row).toMatchObject({ back1: 1, back3: 2, back7: 3 });
	});

	test("needs a new join, play without AFK, and having got in at first", () => {
		const row = one({
			joins: ["over", "afk", "never"].map((id) => join(id)),
			laterJoins: new Set([
				later("afk", "2026-12-14"),
				later("never", "2026-12-14"),
			]),
			plays: [
				play("over", 900),
				// Stayed over midnight: play time on the next day without a join.
				play("over", 900, "2026-12-14"),
				play("afk", 900),
				play("afk", 900, "2026-12-14", 880),
				play("never", 900, "2026-12-14"),
			],
		});
		expect(row).toMatchObject({ back1: 0, back3: 0, back7: 0, gotIn: 2 });
	});
});

describe("loading", () => {
	test("counts joins, and leaves out those without a record", () => {
		const row = one({
			joins: [
				join("a", { entered: false }),
				join("a", { entered: true, loadSeconds: 90 }),
				join("b", { entered: true, loadSeconds: 30 }),
				join("c", { entered: true }),
				join("d"),
			],
		});
		expect(row).toMatchObject({
			connected: 4,
			joinsLeft: 1,
			joinsRecorded: 4,
			loads: [30, 90],
		});
	});

	test("the launcher answers are apart, and not recorded is its own", () => {
		const rows = count({
			joins: [
				join("a", { launcher: true }),
				join("b", { launcher: false }),
				join("c"),
			],
		});
		expect(rows.map((row) => row.launcher)).toEqual([true, false, null]);
	});
});

test("medianOf", () => {
	expect(medianOf([])).toBeNull();
	expect(medianOf([9, 1, 5])).toBe(5);
	expect(medianOf([1, 2, 10, 20])).toBe(6);
});

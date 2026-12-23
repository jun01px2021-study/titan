import { describe, expect, test } from "bun:test";
import type {
	ConsoleFeedPart,
	ConsoleLine,
} from "@hype/contracts/server-console";

import {
	consoleText,
	FEED_MAX,
	joinRows,
	mergeFeed,
	NO_FEED,
	newSince,
	rowsOf,
} from "./feed";

const line = (seq: number, t = seq): ConsoleLine => ({
	kind: "other",
	seq,
	t,
	text: `line ${seq}`,
});
const part = (
	serverId: string,
	lines: ConsoleLine[],
	extra: Partial<ConsoleFeedPart> = {}
): ConsoleFeedPart => ({
	cursor: lines.at(-1)?.seq ?? 0,
	gap: false,
	lines,
	seenAt: null,
	serverId,
	...extra,
});
const keys = (rows: readonly { seq: number; serverId: string }[]) =>
	rows.map((row) => `${row.serverId}${row.seq}`);

describe("the console feed (titantf/titan#1748)", () => {
	test("several servers are one list by time", () => {
		const state = mergeFeed(NO_FEED, [
			part("a", [line(1, 10), line(2, 30)]),
			part("b", [line(1, 20)]),
		]);
		expect(keys(state.rows)).toEqual(["a1", "b1", "a2"]);
		expect(state.cursors).toEqual({ a: 2, b: 1 });
	});

	test("a line that comes twice is shown once", () => {
		const first = mergeFeed(NO_FEED, [part("a", [line(1), line(2)])]);
		const next = mergeFeed(first, [part("a", [line(2), line(3)])]);
		expect(keys(next.rows)).toEqual(["a1", "a2", "a3"]);
	});

	test("nothing new keeps the same list", () => {
		const first = mergeFeed(NO_FEED, [part("a", [line(1)])]);
		const next = mergeFeed(first, [part("a", [], { cursor: 1 })]);
		expect(next.rows).toBe(first.rows);
	});

	test("a server's lines stay in its own order when its clock goes back", () => {
		const first = mergeFeed(NO_FEED, [part("a", [line(1, 50)])]);
		const next = mergeFeed(first, [part("a", [line(2, 40)])]);
		expect(keys(next.rows)).toEqual(["a1", "a2"]);
		expect(next.rows.at(-1)?.t).toBe(40);
	});

	test("after a gap that server starts again and the other one stays", () => {
		const first = mergeFeed(NO_FEED, [
			part("a", [line(1)]),
			part("b", [line(2)]),
		]);
		const next = mergeFeed(first, [part("a", [line(90)], { gap: true })]);
		expect(keys(next.rows)).toEqual(["b2", "a90"]);
	});

	test("the page holds a limited number of lines", () => {
		const lines = Array.from({ length: FEED_MAX + 5 }, (_, i) => line(i + 1));
		const { rows } = mergeFeed(NO_FEED, [part("a", lines)]);
		expect(rows).toHaveLength(FEED_MAX);
		expect(rows.at(-1)?.seq).toBe(FEED_MAX + 5);
	});

	test("counts what came after a held view", () => {
		const rows = [
			...rowsOf("a", [line(1), line(2)]),
			...rowsOf("b", [line(9)]),
		];
		expect(newSince(rows, { a: 1, b: 9 })).toBe(1);
	});

	test("older lines join the list once", () => {
		const newer = rowsOf("a", [line(3), line(4)]);
		expect(keys(joinRows(rowsOf("a", [line(2), line(3)]), newer))).toEqual([
			"a2",
			"a3",
			"a4",
		]);
	});

	test("as text: the time, the server and the sender", () => {
		const rows = rowsOf("a", [{ ...line(1, 0), by: "Boss", text: "> status" }]);
		expect(consoleText(rows, null)).toBe(
			"1970-01-01T00:00:00.000Z Boss: > status"
		);
		expect(consoleText(rows, new Map([["a", "Titan 1"]]))).toBe(
			"1970-01-01T00:00:00.000Z [Titan 1] Boss: > status"
		);
	});
});

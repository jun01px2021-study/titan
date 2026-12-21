// #1126: the console search's own pages and settings rank the way staff
// expect, and recent searches keep the newest without repeats.
import { describe, expect, test } from "bun:test";
import { recordNumberOf } from "@hype/contracts/admin-search";

import {
	type LocalEntry,
	matchEntries,
	pushRecent,
	scoreEntry,
} from "./admin-search-match";

const entries: LocalEntry[] = [
	{ href: "/admin/logs", sub: "People", title: "Staff audit log" },
	{
		href: "/admin/users",
		keywords: "steam ban",
		sub: "People",
		title: "Players",
	},
	{ href: "/admin/servers/logs", sub: "Servers", title: "Server logs" },
	{ href: "/admin/flags#flag-arcade", sub: "Feature flag", title: "arcade" },
];

describe("scoreEntry", () => {
	test("needs every word somewhere", () => {
		expect(scoreEntry(entries[0] as LocalEntry, "audit log")).toBeGreaterThan(
			0
		);
		expect(scoreEntry(entries[0] as LocalEntry, "audit servers")).toBe(0);
		expect(scoreEntry(entries[0] as LocalEntry, "   ")).toBe(0);
	});

	test("a title that starts with the query ranks above a word inside it", () => {
		expect(scoreEntry(entries[2] as LocalEntry, "server")).toBe(3);
		expect(scoreEntry(entries[0] as LocalEntry, "log")).toBe(2);
		expect(scoreEntry(entries[1] as LocalEntry, "ban")).toBe(1);
	});
});

describe("matchEntries", () => {
	test("best first, then list order, capped", () => {
		expect(matchEntries(entries, "log", 5).map((e) => e.href)).toEqual([
			"/admin/logs",
			"/admin/servers/logs",
		]);
		expect(matchEntries(entries, "serv", 5).map((e) => e.href)).toEqual([
			"/admin/servers/logs",
		]);
		expect(matchEntries(entries, "log", 1)).toHaveLength(1);
	});

	test("finds a page by its hidden keywords", () => {
		expect(matchEntries(entries, "STEAM", 5).map((e) => e.title)).toEqual([
			"Players",
		]);
	});
});

describe("pushRecent", () => {
	test("newest first, no repeats in any case, at most max", () => {
		expect(pushRecent(["a", "B", "c"], "b", 3)).toEqual(["b", "a", "c"]);
		expect(pushRecent(["a", "b", "c"], "d", 3)).toEqual(["d", "a", "b"]);
		expect(pushRecent(["a"], "  ", 3)).toEqual(["a"]);
	});
});

describe("recordNumberOf", () => {
	test("reads a ticket or invoice number with or without #", () => {
		expect(recordNumberOf("#123")).toBe(123);
		expect(recordNumberOf(" 42 ")).toBe(42);
		expect(recordNumberOf("12a")).toBeNull();
		expect(recordNumberOf("76561198000000000")).toBeNull();
	});
});

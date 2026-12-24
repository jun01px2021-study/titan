/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import { defineList, LIST_MEMORY_PREFIX, word } from "@hype/ui/lib/list-memory";

import { cleanAddress } from "./clean-addresses";

const TRADE = "64b7f0c2a1b2c3d4e5f60718";

describe("old addresses that chose a tab in the query", () => {
	test.each([
		["/market?tab=tf2", "/outpost"],
		[`/market?tab=tf2&trade=${TRADE}`, `/outpost/${TRADE}`],
		["/market?tab=tf2&show=post", "/outpost/new"],
		["/market?tab=tf2&show=mine", "/outpost/mine"],
		["/market?tab=tf2&show=bookmarks", "/outpost/bookmarks"],
		["/market?tab=tf2&kind=titan&show=mine", "/outpost/mine?kind=titan"],
		[
			"/market?item=team+captain&tab=tf2&side=want",
			"/outpost?item=team+captain&side=want",
		],
		// A trade or a list that cannot be one opens the open trades.
		["/market?tab=tf2&trade=owl&show=toString", "/outpost"],
	])("%s leads to %s", (from, to) => {
		const [path = "", search = ""] = from.split("?");
		expect(cleanAddress(path, `?${search}`)).toBe(to);
	});

	test("an address without one stays, filters and all", () => {
		expect(cleanAddress("/market", "")).toBeNull();
		expect(cleanAddress("/market", "?q=hat&sort=name")).toBeNull();
		expect(cleanAddress("/items", "?tab=tf2")).toBeNull();
	});

	test("a new address is never an old one: one step is enough", () => {
		expect(cleanAddress("/outpost", "?kind=tf2&item=hat")).toBeNull();
	});
});

const clean = (href: string) => {
	const [path = "", search = ""] = href.split("?");
	return cleanAddress(path, `?${search}`);
};

describe("filters kept from before a page had its own address (#1637)", () => {
	test.each([
		[
			"/market?tab=mine&type=Hat&sort=price",
			"/market/mine?type=Hat&sort=price",
		],
		["/events?view=past&type=MvM&going=1", "/events/past?type=MvM&going=1"],
		["/updates?type=blog&year=2025", "/updates/blog?year=2025"],
		["/forum/votes?scope=mine&sort=new", "/forum/votes/mine?sort=new"],
	])("%s leads to %s, and no further", (from, to) => {
		expect(clean(from)).toBe(to);
		expect(clean(to)).toBeNull();
	});

	test("what a list remembered opens on its page and is no old address", () => {
		// The lists with a filter that is named like the key of an old tab.
		for (const [name, choices, paths] of [
			["market", ["type", "sort"], ["/market", "/market/mine"]],
			["events", ["type", "going"], ["/events", "/events/past"]],
			["items", ["type", "quality"], ["/items"]],
			["commands", ["type"], ["/commands"]],
		] as const) {
			const saved = Object.fromEntries(choices.map((key) => [key, "x"]));
			const list = defineList<Record<string, string>>(
				name,
				Object.fromEntries(choices.map((key) => [key, word()]))
			);
			const store = {
				getItem: (key: string) =>
					key === LIST_MEMORY_PREFIX + name ? JSON.stringify(saved) : null,
				setItem: () => undefined,
			};
			const kept = list.read(store);
			expect(kept).toEqual(saved);
			const query = new URLSearchParams(kept as Record<string, string>);
			for (const path of paths) {
				expect([path, cleanAddress(path, `?${query}`)]).toEqual([path, null]);
			}
		}
	});
});

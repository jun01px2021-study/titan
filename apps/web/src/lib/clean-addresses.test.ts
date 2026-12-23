/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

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

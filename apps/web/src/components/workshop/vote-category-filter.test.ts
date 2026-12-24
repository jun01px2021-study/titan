// bun test apps/web/src/components/workshop/vote-category-filter.test.ts
// The Voting Board's category filter (#399): what the address means, and
// links that keep the search.
import { describe, expect, test } from "bun:test";

import { parseVoteCategory, voteBoardHref } from "./vote-category-filter";

describe("the category in the address", () => {
	test("one of the three, anything else shows every vote", () => {
		expect(parseVoteCategory("bug")).toBe("bug");
		expect(parseVoteCategory("suggestion")).toBe("suggestion");
		expect(parseVoteCategory("none")).toBe("none");
		expect(parseVoteCategory("other")).toBeUndefined();
		expect(parseVoteCategory("")).toBeUndefined();
		expect(parseVoteCategory(undefined)).toBeUndefined();
	});
});

describe("a filter's link", () => {
	test("All without a search is the plain board", () => {
		expect(String(voteBoardHref(undefined, undefined))).toBe("/forum/votes");
	});

	test("keeps the search beside the category", () => {
		expect(String(voteBoardHref("bug", undefined))).toBe(
			"/forum/votes?category=bug"
		);
		expect(String(voteBoardHref("none", "map & mode"))).toBe(
			"/forum/votes?search=map+%26+mode&category=none"
		);
		expect(String(voteBoardHref(undefined, "maps"))).toBe(
			"/forum/votes?search=maps"
		);
	});
});

import { describe, expect, test } from "bun:test";

import {
	bestGroupsFirst,
	foldName,
	foldText,
	MATCH,
	matchScore,
	rankByName,
} from "./search-rank";

describe("matchScore", () => {
	test("ignores case, accents and punctuation", () => {
		expect(foldText("koth_Badwater")).toBe("koth badwater");
		expect(foldText("Café!")).toBe("cafe");
		expect(matchScore("koth badwater", "koth_Badwater")).toBe(MATCH.exact);
		expect(matchScore("nametag", "Name Tag")).toBe(MATCH.nearly);
	});

	test("a plural is almost the name itself", () => {
		expect(matchScore("contract", "Contracts")).toBe(MATCH.nearly);
		expect(matchScore("guild", "Guilds")).toBe(MATCH.nearly);
	});

	test("the closer match scores higher", () => {
		const scores = [
			matchScore("market", "Market"),
			matchScore("market", "Markets"),
			matchScore("market", "The bazaar", ["market"]),
			matchScore("market", "Market orders"),
			matchScore("market", "Marketeer"),
			matchScore("market", "My market"),
			matchScore("market", "The marketeer"),
			matchScore("market", "Supermarket"),
			matchScore("market", "Markte"),
			matchScore("market", "Shop"),
		];
		expect(scores).toEqual([...scores].sort((a, b) => b - a));
		expect(new Set(scores).size).toBe(scores.length);
		expect(scores.at(-1)).toBe(0);
	});

	test("two letters find the start of a word, not its middle", () => {
		expect(matchScore("an", "Sandman")).toBe(0);
		expect(matchScore("sa", "Sandman")).toBeGreaterThan(0);
	});

	test("forgives a letter or two", () => {
		expect(matchScore("sevrers", "Servers")).toBe(MATCH.nameTypo);
		expect(matchScore("inventroy", "Inventory")).toBe(MATCH.nameTypo);
		// A letter short, so a little less than the same length.
		expect(matchScore("invntory", "Inventory")).toBeCloseTo(MATCH.nameTypo, 0);
		expect(matchScore("chest", "Ghost")).toBe(0);
		expect(matchScore("mpa", "Map")).toBe(0);
	});

	test("words may be in any order", () => {
		expect(matchScore("hat santa", "Santa Hat")).toBeGreaterThan(0);
		expect(matchScore("hat rocket", "Santa Hat")).toBe(0);
	});

	test("nothing typed, nothing found", () => {
		expect(matchScore("", "Market")).toBe(0);
		expect(matchScore("!!", "Market")).toBe(0);
	});
});

describe("rankByName", () => {
	const names = ["Santa Hat", "Hat", "Hats of Honor", "Rocket", "Chat"];
	const rank = (typed: string, limit?: number) =>
		rankByName(names, typed, (name) => foldName(name), limit).map(
			({ row }) => row
		);

	test("best first, only what fits", () => {
		expect(rank("hat")).toEqual(["Hat", "Hats of Honor", "Santa Hat", "Chat"]);
		expect(rank("hat", 2)).toEqual(["Hat", "Hats of Honor"]);
		expect(rank("medal")).toEqual([]);
	});
});

describe("bestGroupsFirst", () => {
	test("by the best result of each, ties in their own order", () => {
		const group = (key: string, ...scores: (number | undefined)[]) => ({
			items: scores.map((score) => ({ score })),
			key,
		});
		const sorted = bestGroupsFirst([
			group("players", 85),
			group("posts", undefined),
			group("pages", 40, 97),
			group("maps", 85),
		]);
		expect(sorted.map(({ key }) => key)).toEqual([
			"pages",
			"players",
			"maps",
			"posts",
		]);
	});
});

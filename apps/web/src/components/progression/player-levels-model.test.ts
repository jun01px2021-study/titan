import { describe, expect, test } from "bun:test";

import { levelsFromResponse } from "@/components/progression/player-levels-model";

describe("levelsFromResponse", () => {
	test("a private profile seen by someone else: the career level alone", () => {
		expect(
			levelsFromResponse({
				battlepass: null,
				cards: null,
				career: 42,
				items: null,
				season: null,
			})
		).toEqual([{ kind: "career", level: 42 }]);
	});

	test("every level, in the order career, season, pass, items, cards", () => {
		expect(
			levelsFromResponse({
				battlepass: 17,
				cards: { complete: false, level: 3 },
				career: 120,
				items: { complete: true, level: 25 },
				pastSeason: true,
				season: 9,
			})
		).toEqual([
			{ kind: "career", level: 120 },
			{ kind: "season", level: 9 },
			{ kind: "pass", level: 17 },
			{ complete: true, kind: "items", level: 25 },
			{ complete: false, kind: "cards", level: 3 },
		]);
	});

	test("after a rebirth the career chip keeps the plain level (#1916)", () => {
		expect(
			levelsFromResponse({
				battlepass: null,
				cards: null,
				career: 245,
				careerLifetime: 1200,
				items: null,
				rebirths: 4,
				season: null,
			})
		).toEqual([{ kind: "career", level: 245, rebirths: 4 }]);
	});

	test("no past season: the career level alone, no season chip (#1323)", () => {
		const kinds = levelsFromResponse({
			battlepass: null,
			cards: null,
			career: 12,
			items: null,
			season: 12,
			seasonRank: { place: 3, season: 1 },
		}).map((l) => l.kind);
		expect(kinds).toEqual(["career"]);
	});

	test("no season chip below level 1", () => {
		const kinds = levelsFromResponse({
			battlepass: null,
			cards: null,
			career: 1,
			items: null,
			season: 0,
		}).map((l) => l.kind);
		expect(kinds).toEqual(["career"]);
	});

	test("the season chip carries its place and season number when ranked (#808)", () => {
		const season = levelsFromResponse({
			battlepass: null,
			cards: null,
			career: 10,
			items: null,
			pastSeason: true,
			season: 4,
			seasonRank: { place: 37, season: 12 },
		}).find((l) => l.kind === "season");
		expect(season).toEqual({ kind: "season", level: 4, place: 37, season: 12 });
	});

	test("no season rank without a place: an unranked player shows the level alone", () => {
		const season = levelsFromResponse({
			battlepass: null,
			cards: null,
			career: 10,
			items: null,
			pastSeason: true,
			season: 4,
			seasonRank: null,
		}).find((l) => l.kind === "season");
		expect(season).toEqual({ kind: "season", level: 4 });
	});
});

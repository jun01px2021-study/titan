/// <reference types="bun" />
// Festive contracts on the hub (#482): a contract is festive only while its
// season runs, and the progress line reads the Flair season entry as is.
import { describe, expect, test } from "bun:test";
import type { FlairSeasonProgress } from "@hype/contracts/flair";
import {
	CHRISTMAS_2026,
	type FlairItem,
	findFlairItem,
} from "@hype/contracts/flair-catalog";

import {
	festiveProgress,
	festiveReward,
	hubFestiveReward,
	SEASON_REWARD_HREF,
} from "./festive";

const SANTA = "hat-santa-2026";
const IN_SEASON = Date.UTC(2026, 11, 20, 12);
const santa = findFlairItem(SANTA) as FlairItem;

const entry = (done: number, open = true): FlairSeasonProgress => ({
	done,
	itemId: SANTA,
	need: 5,
	open,
});

describe("festiveReward", () => {
	test("a Christmas contract counts toward Santa Hat 2026 in the season", () => {
		expect(festiveReward({ season: CHRISTMAS_2026.id }, IN_SEASON)?.id).toBe(
			SANTA
		);
		expect(
			festiveReward({ season: CHRISTMAS_2026.id }, CHRISTMAS_2026.from)?.id
		).toBe(SANTA);
	});

	test("nothing before or after the season's dates", () => {
		const season = CHRISTMAS_2026.id;
		expect(festiveReward({ season }, CHRISTMAS_2026.from - 1)).toBeNull();
		expect(festiveReward({ season }, CHRISTMAS_2026.until)).toBeNull();
	});

	test("nothing for an untagged contract or a season without a reward", () => {
		expect(festiveReward({}, IN_SEASON)).toBeNull();
		expect(festiveReward({ season: "" }, IN_SEASON)).toBeNull();
		expect(festiveReward({ season: "easter-2027" }, IN_SEASON)).toBeNull();
	});

	test("the hub has a festive reward while one of its contracts is festive", () => {
		const season = CHRISTMAS_2026.id;
		expect(hubFestiveReward([{}, { season }], IN_SEASON)?.id).toBe(SANTA);
		expect(hubFestiveReward([{}, {}], IN_SEASON)).toBeNull();
		expect(hubFestiveReward([{ season }], CHRISTMAS_2026.until)).toBeNull();
	});
});

describe("festiveProgress", () => {
	test("n of 5 toward the hat, from the season entry", () => {
		expect(
			festiveProgress(santa, { owned: [], seasonProgress: [entry(2)] })
		).toEqual({
			done: 2,
			earned: false,
			need: 5,
			text: "2 of 5 festive contracts toward Santa Hat 2026",
		});
	});

	test("5 of 5, or owned, says it is earned", () => {
		const earned = "Santa Hat 2026 earned: 5 of 5 festive contracts done";
		expect(
			festiveProgress(santa, { owned: [], seasonProgress: [entry(5)] })?.text
		).toBe(earned);
		expect(
			festiveProgress(santa, { owned: [SANTA], seasonProgress: [entry(3)] })
		).toMatchObject({ done: 5, earned: true, text: earned });
	});

	test("no line without an open entry (not loaded, closed, none)", () => {
		expect(festiveProgress(santa, undefined)).toBeNull();
		expect(
			festiveProgress(santa, { owned: [], seasonProgress: [] })
		).toBeNull();
		expect(
			festiveProgress(santa, { owned: [], seasonProgress: [entry(2, false)] })
		).toBeNull();
	});

	test("links to the Loadout's look, where the hat tile shows", () => {
		expect(SEASON_REWARD_HREF).toBe("/loadout/site#look");
	});
});

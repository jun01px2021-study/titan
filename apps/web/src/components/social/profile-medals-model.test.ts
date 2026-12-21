import { describe, expect, test } from "bun:test";
import { LEGACY_BADGE_TITAN2 } from "@hype/contracts/flair-legacy";
import {
	DONOR_MEDAL_CENTS,
	donorTierCents,
	type PlayerMedals,
} from "@hype/contracts/medal-progress";
import type { PlayerLevelsResponse } from "@hype/contracts/player-levels";

import { DONOR_CENTS } from "@/components/badges-3d/medal-kit";

import {
	earnedShelves,
	profileMedalSources,
	windowFamily,
} from "./profile-medals-model";

const NOW = new Date("2026-12-21T12:00:00.000Z");

const medals: PlayerMedals = {
	flair: { badgeYear: 2019, owned: [LEGACY_BADGE_TITAN2] },
	progress: {
		advent: [],
		challengeSets: 0,
		commits: 0,
		contractRanks: [],
		// The server sends the tier only: $25 for anything from $25 to $49.99.
		donatedCents: 2500,
		memberSince: "2019-04-02T00:00:00.000Z",
		santa: { gave: null, joined: null, opened: null },
	},
};

const levels: PlayerLevelsResponse = {
	battlepass: null,
	cards: null,
	career: 60,
	items: null,
	season: null,
};

const shelvesOf = (m: PlayerMedals | null) =>
	earnedShelves(
		profileMedalSources({
			levels,
			medals: m,
			now: NOW,
			seasonList: [],
			seasons: null,
		})
	);

describe("profile medals (#769)", () => {
	test("only earned medals, family by family, the newest first", () => {
		const shelves = shelvesOf(medals);
		expect(shelves.map((s) => s.title)).toEqual([
			"Career",
			"Legacy medals",
			"Years with Titan",
			"Donor",
		]);
		expect(shelves.every((s) => s.medals.every((m) => m.earned))).toBe(true);
		const ids = (title: string) =>
			shelves.find((s) => s.title === title)?.medals.map((m) => m.id);
		// Level 60: the grades from 1, 26 and 51, the highest first.
		expect(ids("Career")).toEqual(["career-2-1", "career-1-1", "career-0-1"]);
		// Since 2 April 2019: seven whole years on 21 December 2026.
		expect(ids("Years with Titan")).toEqual([
			"years-7",
			"years-5",
			"years-3",
			"years-1",
		]);
		expect(ids("Legacy medals")).toEqual(["legacy-2"]);
		expect(ids("Donor")).toEqual(["donor-2", "donor-1"]);
	});

	test("someone else's donor total reads as its tier, never an amount", () => {
		const donor = shelvesOf(medals).find((s) => s.family === "donor");
		expect(donor?.medals[0]?.detail).toBe("$25 or more given");
	});

	test("without the medals read, the levels still give the career medals", () => {
		expect(shelvesOf(null).map((s) => s.title)).toEqual(["Career"]);
	});

	test("career, season and rebirth medals open the badge window", () => {
		expect(windowFamily("career")).toBe("career");
		expect(windowFamily("prestige")).toBe("career");
		expect(windowFamily("season")).toBe("season");
		expect(windowFamily("rebirth")).toBe("rebirth");
		expect(windowFamily("donor")).toBeNull();
		expect(windowFamily("legacy")).toBeNull();
	});

	test("the donor tiers match the medal kit, and a total cuts to its tier", () => {
		expect([...DONOR_MEDAL_CENTS]).toEqual([...DONOR_CENTS]);
		expect(donorTierCents(0)).toBe(0);
		expect(donorTierCents(499)).toBe(0);
		expect(donorTierCents(500)).toBe(500);
		expect(donorTierCents(3150)).toBe(2500);
		expect(donorTierCents(9_999_999)).toBe(50_000);
	});
});

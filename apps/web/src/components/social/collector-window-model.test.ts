import { describe, expect, test } from "bun:test";
import {
	COLLECTOR_RANKS,
	collectorPointsFor,
} from "@hype/contracts/collector-levels";
import type { PlayerLevelsResponse } from "@hype/contracts/player-levels";

import {
	collectorPlace,
	collectorRankOf,
	collectorTrack,
} from "./collector-window-model";

const levels = (
	items: PlayerLevelsResponse["items"],
	cards: PlayerLevelsResponse["cards"] = null
): PlayerLevelsResponse => ({
	battlepass: null,
	cards,
	career: 10,
	items,
	season: null,
});

describe("collector window (#1212)", () => {
	test("a track is the medal collection's six ranks and the Completionist", () => {
		const track = collectorTrack("items", null);
		expect(track.title).toBe("Item collector");
		expect(track.ranks.map((t) => t.name)).toEqual([...COLLECTOR_RANKS]);
		expect(track.ranks.map((t) => [t.from, t.to])).toEqual([
			[1, 4],
			[5, 9],
			[10, 14],
			[15, 19],
			[20, 24],
			[25, null],
		]);
		expect(track.ranks.map((t) => t.medal.id)[2]).toBe("collector-items-2");
		expect(track.completionist?.medal.id).toBe("collector-items-complete");
		expect(track.ranks.some((t) => t.medal.earned)).toBe(false);
		expect(collectorTrack("cards", null).title).toBe("Card collector");
	});

	test("earned ranks follow the player's level; the Completionist needs everything", () => {
		const track = collectorTrack(
			"cards",
			levels(null, { complete: false, level: 12 })
		);
		expect(track.ranks.map((t) => t.medal.earned)).toEqual([
			true,
			true,
			true,
			false,
			false,
			false,
		]);
		expect(track.completionist?.medal.earned).toBe(false);
		const done = collectorTrack("items", levels({ complete: true, level: 7 }));
		expect(done.completionist?.medal.earned).toBe(true);
	});

	test("the place: levels and points to the next rank", () => {
		expect([1, 4, 5, 24, 25, 90].map(collectorRankOf)).toEqual([
			0, 0, 1, 4, 5, 5,
		]);
		// Level 12 (Hoarder) with 345 points: Collector at level 15.
		const place = collectorPlace({ complete: false, level: 12, points: 345 });
		expect(place).toMatchObject({ levelsToRank: 3, nextRank: 3, rank: 2 });
		expect(place.progress).toEqual({
			into: 345 - collectorPointsFor(10),
			need: collectorPointsFor(15) - collectorPointsFor(10),
			target: 15,
		});
		// At the top rank the bar is toward the next level.
		const top = collectorPlace({ complete: false, level: 30, points: 2200 });
		expect(top).toMatchObject({ levelsToRank: 0, nextRank: null, rank: 5 });
		expect(top.progress?.target).toBe(31);
		// An older answer without points: no bar, the levels still count.
		expect(collectorPlace({ complete: false, level: 3 })).toMatchObject({
			levelsToRank: 2,
			progress: null,
		});
	});
});

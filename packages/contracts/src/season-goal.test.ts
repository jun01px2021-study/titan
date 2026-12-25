import { describe, expect, test } from "bun:test";

import {
	SEASON_GOAL_TRACKS,
	seasonGoalAmounts,
	seasonGoalPercent,
} from "./season-goal";

const GOALS = { healing: 1000, kills: 100, rounds: 10 };

describe("the season goal", () => {
	test("asks for a little more than the pace, in round numbers", () => {
		expect(
			seasonGoalAmounts(
				{ healing: 50_000_000, kills: 3525, rounds: 253 },
				25,
				90
			)
		).toEqual({ healing: 200_000_000, kills: 14_000, rounds: 1100 });
	});

	test("is never free after a quiet season", () => {
		const least = Object.fromEntries(
			SEASON_GOAL_TRACKS.map((t) => [t.id, t.least])
		);
		expect(
			seasonGoalAmounts({ healing: 0, kills: 0, rounds: 0 }, 30, 30)
		).toEqual(least as ReturnType<typeof seasonGoalAmounts>);
	});

	test("the meter is the average of the tracks, each up to its own goal", () => {
		expect(seasonGoalPercent({ healing: 0, kills: 0, rounds: 0 }, GOALS)).toBe(
			0
		);
		expect(
			seasonGoalPercent({ healing: 500, kills: 50, rounds: 5 }, GOALS)
		).toBe(50);
		expect(
			seasonGoalPercent({ healing: 9000, kills: 900, rounds: 0 }, GOALS)
		).toBeCloseTo(66.67, 1);
		expect(
			seasonGoalPercent({ healing: 1000, kills: 100, rounds: 11 }, GOALS)
		).toBe(100);
	});
});

import { describe, expect, test } from "bun:test";

import {
	WIN_RUN,
	WIN_RUN_LADDER,
	WIN_RUN_TOP,
	winRunAfter,
	winRunLine,
	winRunPrize,
} from "./win-run";
import { prizeText } from "./win-run-text";

/** Plays the games one after the other: true is a win. */
const play = (games: boolean[]) => {
	let run: ReturnType<typeof winRunAfter> = { end: null, losses: 0, wins: 0 };
	for (const won of games) {
		run = winRunAfter(run, won);
	}
	return run;
};

describe("the rules of a win run", () => {
	test("wins and losses are counted apart", () => {
		expect(play([true, false, true, true, false])).toEqual({
			end: null,
			losses: 2,
			wins: 3,
		});
	});

	test("the third loss ends it, and so does the last win", () => {
		expect(play([true, false, false, false])).toEqual({
			end: "losses",
			losses: WIN_RUN.lossLimit,
			wins: 1,
		});
		expect(play(new Array(WIN_RUN_TOP).fill(true)).end).toBe("top");
		expect(play(new Array(WIN_RUN_TOP - 1).fill(true)).end).toBeNull();
	});
});

describe("the rewards", () => {
	test("every win is worth more than the one before", () => {
		for (const [index, prize] of WIN_RUN_LADDER.entries()) {
			const before = WIN_RUN_LADDER[index - 1];
			expect(prize.xp).toBeGreaterThan(before?.xp ?? 0);
			expect(prize.gems).toBeGreaterThanOrEqual(before?.gems ?? 0);
		}
	});

	test("no win pays nothing", () => {
		expect(winRunPrize(0)).toBeNull();
		expect(winRunPrize(1)).toEqual({ chest: null, gems: 0, xp: 100 });
		expect(winRunPrize(WIN_RUN_TOP)?.chest).toBe("Rare");
	});

	// Raising this pays more real value: ask the owner first (titantf/titan#213).
	test("a week pays at most 15,000 XP, 375 gems and 3 Rare Chests", () => {
		const top = winRunPrize(WIN_RUN_TOP);
		expect((top?.xp ?? 0) * WIN_RUN.runsPerWeek).toBe(15_000);
		expect((top?.gems ?? 0) * WIN_RUN.runsPerWeek).toBe(375);
		expect(WIN_RUN.runsPerWeek).toBe(3);
	});
});

describe("the words", () => {
	test("a reward", () => {
		expect(prizeText({ chest: null, gems: 0, xp: 100 })).toBe("100 XP");
		expect(prizeText({ chest: null, gems: 1, xp: 1200 })).toBe(
			"1,200 XP and 1 gem"
		);
		expect(prizeText({ chest: "Rare", gems: 125, xp: 5000 })).toBe(
			"5,000 XP, 125 gems and a Rare Chest"
		);
	});

	test("the line after a game", () => {
		expect(
			winRunLine({ end: null, losses: 2, paid: null, wins: 4 }, true)
		).toBe(
			"Win run: won. 4 wins, 1 loss left. Next reward: 1,200 XP and 25 gems."
		);
		expect(
			winRunLine({ end: "losses", losses: 3, paid: null, wins: 0 }, false)
		).toBe("Win run over with 0 wins. No reward this time.");
		expect(
			winRunLine(
				{ end: "top", losses: 1, paid: winRunPrize(10), wins: 10 },
				true
			)
		).toBe(
			"Win run complete with 10 wins! You got 5,000 XP, 125 gems and a Rare Chest."
		);
	});
});

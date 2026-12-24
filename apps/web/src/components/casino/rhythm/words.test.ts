/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import type { RhythmPlayed } from "@hype/contracts/rhythm";

import {
	hitText,
	noteText,
	offsetText,
	PAY_ROWS,
	payingText,
	reasonText,
	roundText,
	scoreText,
	secondsText,
} from "./words";

const ROUND: RhythmPlayed = {
	bpm: 120,
	capped: false,
	coins: 10,
	endedAt: "2026-01-01T12:00:00.000Z",
	extra: 1,
	good: 4,
	id: "a",
	missed: 2,
	outcome: "played",
	payout: 12,
	perfect: 94,
	score: 943,
	tooExact: false,
};

describe("the words of Hold the Beat", () => {
	test("scores, times and offsets", () => {
		expect(scoreText(943)).toBe("94.3%");
		expect(scoreText(900)).toBe("90%");
		expect(secondsText(4015)).toBe("4.0 s");
		expect(offsetText(-12)).toBe("12 ms early");
		expect(offsetText(7)).toBe("7 ms late");
		expect(hitText(0)).toBe("exact");
		expect(hitText(null)).toBe("missed");
	});

	test("the pay table is the agreed one", () => {
		expect(PAY_ROWS.map(({ from, pays }) => `${from}: ${pays}`)).toEqual([
			"97% or more: 1.5 times",
			"90% or more: 1.25 times",
			"80% or more: Your stake back",
			"60% or more: Half back",
			"Less: Nothing",
		]);
	});

	test("a round says why it paid less than its score", () => {
		expect(reasonText(ROUND)).toBeNull();
		expect(noteText(ROUND)).toBeNull();
		expect(reasonText({ ...ROUND, tooExact: true })).toContain("No person");
		expect(reasonText({ ...ROUND, capped: true })).toContain("10 rounds");
		// The stake back is what the score pays anyway.
		expect(reasonText({ ...ROUND, score: 850, tooExact: true })).toBeNull();
		expect(reasonText({ ...ROUND, outcome: "timeout" })).toContain("in time");
	});

	test("a round in the list", () => {
		expect(roundText(ROUND)).toBe(
			"94.3%: 94 perfect, 4 good, 2 missed, 1 extra"
		);
		expect(roundText({ ...ROUND, outcome: "timeout" })).toBe(
			"Not finished in time"
		);
	});

	test("the rounds with a profit that are left", () => {
		expect(payingText(3)).toBe("3 of 10 rounds with a profit left today.");
		expect(payingText(0)).toContain("until midnight UTC");
	});
});

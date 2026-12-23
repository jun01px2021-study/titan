import { describe, expect, test } from "bun:test";

import { scoreText, scoreTone, scoreWords } from "./reputation-format";

describe("trade score", () => {
	test("shows its sign", () => {
		expect([12, 0, -3].map(scoreText)).toEqual(["+12", "0", "−3"]);
	});

	test("has a colour of its own above and below zero", () => {
		expect(new Set([12, 0, -3].map(scoreTone)).size).toBe(3);
	});

	test("reads as a sentence", () => {
		expect(scoreWords({ score: 1, trades: 1 })).toBe(
			"Trade score +1, 1 finished trade"
		);
		expect(scoreWords({ score: -2, trades: 14 })).toBe(
			"Trade score −2, 14 finished trades"
		);
	});
});

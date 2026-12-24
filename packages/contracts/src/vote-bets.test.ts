// bun test packages/contracts/src/vote-bets.test.ts
import { describe, expect, test } from "bun:test";

import { COIN_STAKE_MAX } from "./coinflip";
import { placeVoteBetSchema, voteBetsCloseAt } from "./vote-bets";

const closes = (from: string, to: string) =>
	voteBetsCloseAt(new Date(from), new Date(to)).toISOString();

describe("when the bets close", () => {
	test("a short vote: at half of the voting time", () => {
		expect(closes("2026-12-07T00:00:00Z", "2026-12-07T10:00:00Z")).toBe(
			"2026-12-07T05:00:00.000Z"
		);
		expect(closes("2026-12-07T00:00:00Z", "2026-12-09T00:00:00Z")).toBe(
			"2026-12-08T00:00:00.000Z"
		);
	});

	test("a longer vote: 24 hours before the end", () => {
		expect(closes("2026-12-07T00:00:00Z", "2026-12-12T18:00:00Z")).toBe(
			"2026-12-11T18:00:00.000Z"
		);
	});
});

describe("what a bet may be", () => {
	const optionId = "a".repeat(24);
	const ok = (body: unknown) => placeVoteBetSchema.safeParse(body).success;

	test("whole coins from 1 to the most a game takes, on one option", () => {
		expect(ok({ coins: 1, optionId })).toBe(true);
		expect(ok({ coins: COIN_STAKE_MAX, optionId })).toBe(true);
		for (const coins of [0, -5, 1.5, COIN_STAKE_MAX + 1, "10"]) {
			expect(ok({ coins, optionId })).toBe(false);
		}
		expect(ok({ coins: 5, optionId: "x" })).toBe(false);
	});

	test("nothing but coins", () => {
		expect(ok({ coins: 5, items: ["x"], optionId })).toBe(false);
	});
});

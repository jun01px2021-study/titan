import { describe, expect, test } from "bun:test";

import {
	advanceCount,
	cutWords,
	defaultRounds,
	nextMonday,
	rewardPlacesProblem,
	roundState,
	scheduleProblem,
} from "./tournaments";

const cut = (
	eligible: number,
	finished: number,
	keep: number,
	last = false
): number => advanceCount({ eligible, finished, keep, last });

describe("how many go on", () => {
	test("a full field uses the cut-offs staff set", () => {
		expect(cut(4000, 2500, 0)).toBe(2500);
		expect(cut(2500, 1200, 500)).toBe(500);
		expect(cut(500, 300, 100)).toBe(100);
		expect(cut(100, 80, 50)).toBe(50);
		expect(cut(50, 30, 1, true)).toBe(1);
	});

	test("a small field is cut to half, so each round still matters", () => {
		expect(cut(20, 20, 500)).toBe(10);
		expect(cut(10, 10, 100)).toBe(5);
		expect(cut(5, 5, 50)).toBe(3);
		expect(cut(3, 3, 50)).toBe(2);
	});

	test("only players who finish go on, but never fewer than two", () => {
		expect(cut(40, 7, 100)).toBe(7);
		expect(cut(40, 1, 100)).toBe(2);
		expect(cut(40, 0, 0)).toBe(2);
		expect(cut(1, 1, 100)).toBe(1);
		expect(cut(0, 0, 100)).toBe(0);
	});

	test("the final has one winner, also when nobody finished", () => {
		expect(cut(2, 0, 1, true)).toBe(1);
		expect(cut(0, 0, 1, true)).toBe(0);
	});

	test("the schedule says it in words", () => {
		expect(cutWords(0, false)).toBe("Everyone who finishes goes on");
		expect(cutWords(1500, false)).toBe("The first 1,500 who finish go on");
		expect(cutWords(1, true)).toBe("First place wins the tournament");
	});
});

describe("the two weeks", () => {
	const start = new Date("2027-01-04T00:00:00.000Z");
	const rounds = defaultRounds(start);

	test("start on the next Monday, also when today is one", () => {
		expect(nextMonday(new Date("2026-12-31T10:00:00Z"))).toEqual(start);
		expect(nextMonday(new Date("2026-12-28T00:00:00Z"))).toEqual(start);
		expect(nextMonday(new Date("2027-01-03T23:59:00Z"))).toEqual(start);
	});

	test("have six rounds that follow each other and end on a Sunday", () => {
		expect(rounds).toHaveLength(6);
		expect(scheduleProblem(rounds)).toBeNull();
		for (const [i, round] of rounds.entries()) {
			expect(round.startsAt).toEqual(rounds[i - 1]?.endsAt ?? start);
		}
		expect(rounds.at(-1)?.endsAt).toEqual(new Date("2027-01-18T00:00:00Z"));
	});

	test("a round that is too short, too long or too early is named", () => {
		const at = (hours: number) => new Date(start.getTime() + hours * 3_600_000);
		const round = (from: number, to: number) => ({
			endsAt: at(to),
			startsAt: at(from),
		});
		expect(scheduleProblem([round(0, 0.5)])).toContain("Round 1");
		expect(scheduleProblem([round(0, 24), round(24, 24 * 20)])).toContain(
			"Round 2 can last"
		);
		expect(scheduleProblem([round(0, 24), round(23, 48)])).toBe(
			"Round 2 must start after round 1 ends"
		);
	});
});

test("a round is upcoming, open, being counted and done", () => {
	const now = new Date("2027-01-05T00:00:00Z");
	const later = new Date("2027-01-06T00:00:00Z");
	const before = new Date("2027-01-04T00:00:00Z");
	expect(roundState({ endsAt: later }, now)).toBe("upcoming");
	expect(roundState({ endsAt: later, openedAt: before }, now)).toBe("open");
	expect(roundState({ endsAt: before, openedAt: before }, now)).toBe(
		"counting"
	);
	expect(
		roundState({ cutAt: now, endsAt: before, openedAt: before }, now)
	).toBe("done");
});

test("each place has one reward row", () => {
	const tier = (fromPlace: number, toPlace: number) => ({ fromPlace, toPlace });
	expect(rewardPlacesProblem([tier(1, 1), tier(2, 10)])).toBeNull();
	expect(rewardPlacesProblem([tier(1, 3), tier(3, 10)])).not.toBeNull();
	expect(rewardPlacesProblem([tier(4, 2)])).not.toBeNull();
});

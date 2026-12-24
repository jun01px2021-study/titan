import { describe, expect, test } from "bun:test";

import { standing } from "./tug-text";

const team = (score: number) => ({ active: 5, players: 6, score, xp: 0 });
const teams = (black: number, white: number) => ({
	black: team(black),
	white: team(white),
});

describe("standing", () => {
	test("names the side in front while the event runs", () => {
		const live = { phase: "live", winner: null } as const;
		expect(standing({ ...live, teams: teams(3000, 500) })).toBe(
			"Black leads by 2,500 XP a player."
		);
		expect(standing({ ...live, teams: teams(0, 0) })).toBe(
			"Both sides are level."
		);
	});

	test("says how it ended", () => {
		const ended = { phase: "ended", teams: teams(3000, 500) } as const;
		expect(standing({ ...ended, winner: "black" })).toBe("Black won.");
		expect(standing({ ...ended, winner: "draw" })).toBe(
			"A draw: both sides win."
		);
		expect(standing({ ...ended, winner: null })).toBe(
			"Nobody pulled the rope."
		);
	});
});

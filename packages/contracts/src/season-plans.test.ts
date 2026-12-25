import { describe, expect, test } from "bun:test";

import {
	SEASON_GOAL_MOST,
	seasonNameProblem,
	seasonPlanInputSchema,
} from "./season-plans";

const INPUT = {
	boss: "any",
	goals: null,
	name: null,
	reason: "Planned with the team",
};

describe("a season's own name", () => {
	test("takes letters of any language and simple punctuation", () => {
		for (const name of ["Frost Season", "Łowy 2027", "Fire & Ice: Part 2!"]) {
			expect(seasonNameProblem(name)).toBeNull();
		}
	});

	test("refuses markup, mentions, wrong lengths and the numbered name", () => {
		for (const name of [
			"",
			"ab",
			"x".repeat(41),
			"<b>Frost</b>",
			"@everyone",
			"Frost\nSeason",
			"Season 4",
			"season4",
		]) {
			expect(seasonNameProblem(name)).not.toBeNull();
		}
	});
});

describe("the settings of a season", () => {
	test("everything automatic is fine, a reason is needed", () => {
		expect(seasonPlanInputSchema.safeParse(INPUT).success).toBe(true);
		expect(
			seasonPlanInputSchema.safeParse({ ...INPUT, reason: " " }).success
		).toBe(false);
	});

	test("a name is trimmed", () => {
		expect(
			seasonPlanInputSchema.parse({ ...INPUT, name: "  Frost Season " }).name
		).toBe("Frost Season");
	});

	test("the boss is one of the two that work, or both", () => {
		expect(
			seasonPlanInputSchema.safeParse({ ...INPUT, boss: "hhh" }).success
		).toBe(false);
	});

	test("a goal is never below the lowest automatic one", () => {
		const goals = { healing: 1_000_000, kills: 1000, rounds: 100 };
		const ok = (patch: Partial<typeof goals>) =>
			seasonPlanInputSchema.safeParse({
				...INPUT,
				goals: { ...goals, ...patch },
			}).success;
		expect(ok({})).toBe(true);
		expect(ok({ kills: 999 })).toBe(false);
		expect(ok({ rounds: 99 })).toBe(false);
		expect(ok({ healing: 999_999 })).toBe(false);
		expect(ok({ kills: 1000.5 })).toBe(false);
		expect(ok({ kills: SEASON_GOAL_MOST + 1 })).toBe(false);
	});
});

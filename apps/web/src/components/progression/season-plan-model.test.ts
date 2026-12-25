/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import {
	type SeasonPlan,
	seasonPlanInputSchema,
} from "@hype/contracts/season-plans";

import {
	automaticTitle,
	bossHint,
	goalWords,
	seasonPlanDraft,
	seasonPlanErrors,
	seasonPlanInput,
} from "./season-plan-model";

const GOALS = { healing: 31_000_000, kills: 1700, rounds: 170 };
const PLAN: SeasonPlan = {
	boss: "any",
	endsAt: "2027-02-01T00:00:00.000Z",
	goalMade: null,
	goals: null,
	name: "Season 3",
	number: 3,
	ownName: null,
	running: false,
	startsAt: "2027-01-01T00:00:00.000Z",
};
const reason = "Planned with the team";

describe("the form of a season's settings", () => {
	test("an untouched form sends everything automatic", () => {
		const input = seasonPlanInput({ ...seasonPlanDraft(PLAN), reason }, PLAN);
		expect(input).toEqual({ boss: "any", goals: null, name: null, reason });
		expect(seasonPlanInputSchema.safeParse(input).success).toBe(true);
	});

	test("typed amounts may have commas; a small or empty one is wrong", () => {
		const draft = {
			...seasonPlanDraft(PLAN),
			amounts: { healing: "31,000,000", kills: "1,700", rounds: "170" },
			goal: "own" as const,
			name: " Frost Season ",
			reason,
		};
		expect(seasonPlanInput(draft, PLAN)).toMatchObject({
			goals: GOALS,
			name: "Frost Season",
		});
		const wrong = {
			...draft,
			amounts: { ...draft.amounts, kills: "999", rounds: "" },
		};
		expect(seasonPlanInput(wrong, PLAN)).toBeNull();
		const errors = seasonPlanErrors(wrong, PLAN);
		expect(errors.kills).toContain("1,000");
		expect(errors.rounds).not.toBeNull();
		expect(errors.healing).toBeNull();
	});

	test("a goal that is made is sent back as it was saved", () => {
		const made = { ...PLAN, goalMade: GOALS };
		const draft = { ...seasonPlanDraft(made), goal: "own" as const, reason };
		expect(seasonPlanInput(draft, made)?.goals).toBeNull();
	});

	test("the numbered name is refused", () => {
		const draft = { ...seasonPlanDraft(PLAN), name: "Season 9", reason };
		expect(seasonPlanErrors(draft, PLAN).name).not.toBeNull();
	});
});

describe("the words", () => {
	test("the goal: automatic, set, or made", () => {
		expect(goalWords(PLAN)).toBe("Automatic");
		expect(goalWords({ ...PLAN, goals: GOALS })).toContain("1,700 kills");
		expect(
			goalWords({ ...PLAN, goalMade: { ...GOALS, kills: 2000 }, goals: GOALS })
		).toContain("2,000 kills");
	});

	test("without a name players see the month, or the Christmas Season", () => {
		expect(automaticTitle(PLAN)).toBe("January");
		expect(automaticTitle({ ...PLAN, ownName: "Frost Season" })).toBe(
			"January"
		);
		expect(automaticTitle({ ...PLAN, number: 1 })).toBe("Christmas Season");
	});

	test("one boss warns about contracts for the other", () => {
		expect(bossHint("any")).toBeNull();
		expect(bossHint("monoculus")).toContain("Merasmus");
		expect(bossHint("merasmus")).toContain("Monoculus");
	});
});

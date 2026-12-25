// The words and the form of a season's settings (#534), without any markup.
import {
	SEASON_GOAL_TRACKS,
	type SeasonGoalAmounts,
	type SeasonGoalTrackId,
} from "@hype/contracts/season-goal";
import {
	SEASON_GOAL_MOST,
	type SeasonBoss,
	type SeasonPlan,
	type SeasonPlanInput,
	seasonGoalLeast,
	seasonNameProblem,
} from "@hype/contracts/season-plans";

import { typedNumber } from "@/components/admin/community-goal/goal-model";
import { seasonTheme } from "@/components/seasons/season-theme";
import { formatNumberFull } from "@/lib/format";

export const SEASON_PLANS_KEY = ["progression", "season-plans"] as const;

export const BOSS_CHOICES: readonly { label: string; value: SeasonBoss }[] = [
	{ label: "Both, picked at random", value: "any" },
	{ label: "Monoculus", value: "monoculus" },
	{ label: "Merasmus", value: "merasmus" },
];

export type GoalMode = "automatic" | "own";

export const GOAL_CHOICES: readonly { label: string; value: GoalMode }[] = [
	{ label: "Automatic, from the season before", value: "automatic" },
	{ label: "Our own amounts", value: "own" },
];

/** Short names, so the three fields fit in one row. */
export const GOAL_FIELDS: readonly { id: SeasonGoalTrackId; label: string }[] =
	[
		{ id: "kills", label: "Kills" },
		{ id: "rounds", label: "Rounds won" },
		{ id: "healing", label: "Healing" },
	];

/** The title players see without a name of its own: its month, or the Christmas Season. */
export const automaticTitle = ({ number, startsAt }: SeasonPlan): string =>
	seasonTheme({ number, startsAt }).name;

export const bossWords = (boss: SeasonBoss): string =>
	BOSS_CHOICES.find((choice) => choice.value === boss)?.label ?? boss;

/** What a pick of one boss means for contracts, or null for both. */
export function bossHint(boss: SeasonBoss): string | null {
	if (boss === "any") {
		return null;
	}
	const other = bossWords(boss === "monoculus" ? "merasmus" : "monoculus");
	return `${other} does not come on Orange maps then, so contracts that ask for ${other} cannot move there.`;
}

/** "1,700 kills, 170 rounds, 31,000,000 healing", in the order of the meter. */
export const amountsWords = (goals: SeasonGoalAmounts): string =>
	SEASON_GOAL_TRACKS.map(
		({ id }) => `${formatNumberFull(goals[id])} ${id}`
	).join(", ");

export function goalWords({ goalMade, goals }: SeasonPlan): string {
	const amounts = goalMade ?? goals;
	return amounts ? amountsWords(amounts) : "Automatic";
}

export interface SeasonPlanDraft {
	amounts: Record<SeasonGoalTrackId, string>;
	boss: SeasonBoss;
	goal: GoalMode;
	name: string;
	reason: string;
}

export function seasonPlanDraft(plan: SeasonPlan): SeasonPlanDraft {
	const text = (id: SeasonGoalTrackId) =>
		plan.goals ? String(plan.goals[id]) : "";
	return {
		amounts: {
			healing: text("healing"),
			kills: text("kills"),
			rounds: text("rounds"),
		},
		boss: plan.boss,
		goal: plan.goals ? "own" : "automatic",
		name: plan.ownName ?? "",
		reason: "",
	};
}

/** The typed amount of a track; null when it is empty or wrong. */
const amountOf = (
	draft: SeasonPlanDraft,
	id: SeasonGoalTrackId
): number | null =>
	typedNumber(draft.amounts[id], {
		max: SEASON_GOAL_MOST,
		min: seasonGoalLeast(id),
		whole: true,
	}) ?? null;

const amountProblem = (
	draft: SeasonPlanDraft,
	id: SeasonGoalTrackId
): string | null =>
	amountOf(draft, id) === null
		? `Enter a whole number from ${formatNumberFull(seasonGoalLeast(id))} to ${formatNumberFull(SEASON_GOAL_MOST)}.`
		: null;

export type SeasonPlanErrors = Record<
	SeasonGoalTrackId | "name",
	string | null
>;

/** What is wrong with each field. A goal that is made is not checked. */
export function seasonPlanErrors(
	draft: SeasonPlanDraft,
	plan: SeasonPlan
): SeasonPlanErrors {
	const name = draft.name.trim();
	const typed = draft.goal === "own" && !plan.goalMade;
	const problem = (id: SeasonGoalTrackId) =>
		typed ? amountProblem(draft, id) : null;
	return {
		healing: problem("healing"),
		kills: problem("kills"),
		name: name === "" ? null : seasonNameProblem(name),
		rounds: problem("rounds"),
	};
}

function goalsOf(
	draft: SeasonPlanDraft,
	plan: SeasonPlan
): SeasonGoalAmounts | null {
	// A made goal stays: send back what is saved.
	if (plan.goalMade) {
		return plan.goals;
	}
	if (draft.goal === "automatic") {
		return null;
	}
	return {
		healing: amountOf(draft, "healing") ?? 0,
		kills: amountOf(draft, "kills") ?? 0,
		rounds: amountOf(draft, "rounds") ?? 0,
	};
}

/** What a save sends, or null while a field is wrong. */
export function seasonPlanInput(
	draft: SeasonPlanDraft,
	plan: SeasonPlan
): SeasonPlanInput | null {
	if (Object.values(seasonPlanErrors(draft, plan)).some(Boolean)) {
		return null;
	}
	return {
		boss: draft.boss,
		goals: goalsOf(draft, plan),
		name: draft.name.trim() || null,
		reason: draft.reason.trim(),
	};
}

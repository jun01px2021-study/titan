/**
 * What "Challenge now" (#1894) asks for on a campaign's step and on the weekly
 * community contract (#1955): their open tasks with the places each counts at.
 * Pure (bun-tested).
 */
import type { ChallengeTargets } from "@hype/contracts/challenge-now";
import type { PlaceFilter } from "@hype/contracts/law-fit";

import { contractTarget } from "@/components/servers/challenge-now/challenge-model";

import type { Campaign, CampaignStep } from "./campaign/campaign-model";
import type { CommunityWeek, HubSet, HubStepRules } from "./types";

type Contract = Parameters<typeof contractTarget>[0];

const placeFilter = (rules: HubStepRules | undefined): PlaceFilter | null =>
	rules
		? {
				gamemodes: { any: rules.modes, none: rules.not?.modes },
				maps: { any: rules.maps, none: rules.not?.maps },
			}
		: null;

const task = (goal: number, progress: number, rules?: HubStepRules) => ({
	goal,
	progress,
	rule: { filter: placeFilter(rules) },
});

/**
 * A step's open tasks. None for a step that is done, locked or paused, in a
 * campaign that ended, or in one that counts on its event's server alone.
 */
export function stepContract(
	set: HubSet,
	{ challenge, goal, progress, state }: CampaignStep
): Contract {
	const open =
		!(set.expired || set.event) &&
		(state === "current" || state === "next") &&
		challenge.status !== "disabled";
	if (!open) {
		return { mode: "all", tasks: [] };
	}
	return {
		mode: "all",
		tasks: challenge.objectives?.map((o) =>
			task(o.goal, o.progress, o.rules)
		) ?? [task(goal, progress, challenge.rules)],
	};
}

/** The first open step of a campaign that asks for a place we can run. */
export const challengeStep = (
	{ set, steps }: Campaign,
	targets: ChallengeTargets | undefined
): CampaignStep | null =>
	steps.find((step) => contractTarget(stepContract(set, step), targets)) ??
	null;

/**
 * The community contract of the week; no task once its goal is met, unless it
 * goes on in Overtime (#1970): then there is always one more point to earn.
 */
export const communityContract = (
	week: Pick<
		CommunityWeek,
		"goal" | "overtime" | "progress" | "rules" | "status"
	>
): Contract => {
	if (week.overtime) {
		// Points still count for the places after the last stage.
		return {
			mode: "all",
			tasks: [task(week.overtime.points + 1, week.overtime.points, week.rules)],
		};
	}
	return {
		mode: "all",
		tasks:
			week.status === "active"
				? [task(week.goal, week.progress, week.rules)]
				: [],
	};
};

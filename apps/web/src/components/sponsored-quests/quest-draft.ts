// The form of a sponsored quest: what is typed, what is wrong with it, and the
// request it becomes. The server checks all of it again.
import { dailyGoalRange } from "@hype/contracts/daily-contract-rules";
import {
	SPONSORED_QUEST_LIMITS as L,
	type SponsoredQuestCreateInput,
	type SponsoredQuestTarget,
	type SponsoredQuestTargetOption,
	sponsoredQuestPool,
} from "@hype/contracts/sponsored-quests";

import {
	goalProblem,
	type TaskDraft,
	taskInput,
	wholeNumber,
} from "@/components/player-contracts/designer/draft";
import { formatNumberFull } from "@/lib/format";

export interface SponsorDraft {
	days: string;
	description: string;
	/** Whole dollars for each player, as typed. */
	reward: string;
	slots: string;
	/** `targetKey` of the sponsor they picked. */
	target: string;
	task: TaskDraft;
}

export const targetKey = ({ id, kind }: SponsoredQuestTargetOption): string =>
	kind === "server" ? id : kind;

export const newSponsorDraft = (
	targets: readonly SponsoredQuestTargetOption[],
	task: TaskDraft
): SponsorDraft => ({
	days: "7",
	description: "",
	reward: "5",
	slots: "10",
	target: targets[0] ? targetKey(targets[0]) : "",
	task,
});

/** All the credits it takes, or null while a number is missing. */
export function poolOf({ reward, slots }: SponsorDraft): number | null {
	const dollars = wholeNumber(reward);
	const players = wholeNumber(slots);
	return dollars === null || players === null
		? null
		: sponsoredQuestPool(dollars * 100, players);
}

const dollars = (cents: number) => `$${formatNumberFull(cents / 100)}`;

const inRange = (typed: string, min: number, max: number): boolean => {
	const value = wholeNumber(typed);
	return value !== null && value >= min && value <= max;
};

/** The first thing to fix before it can be sent, or null. */
export function draftProblem(
	draft: SponsorDraft,
	balanceCents: number
): string | null {
	if (goalProblem(draft.task, dailyGoalRange)) {
		return "Check the goal of the objective.";
	}
	if (!inRange(draft.reward, L.rewardMinCents / 100, L.rewardMaxCents / 100)) {
		return `The reward is ${dollars(L.rewardMinCents)} to ${dollars(L.rewardMaxCents)} for each player, in whole dollars.`;
	}
	if (!inRange(draft.slots, L.slotsMin, L.slotsMax)) {
		return `${L.slotsMin} to ${L.slotsMax} players can be paid.`;
	}
	if (!inRange(draft.days, L.durationMinDays, L.durationMaxDays)) {
		return `It runs ${L.durationMinDays} to ${L.durationMaxDays} days.`;
	}
	const pool = poolOf(draft) ?? 0;
	if (pool > L.poolMaxCents) {
		return `All rewards together can be ${dollars(L.poolMaxCents)} at most.`;
	}
	return pool > balanceCents
		? "You do not have enough credits for this."
		: null;
}

/** The request of a draft without a problem. */
export function draftBody(draft: SponsorDraft): SponsoredQuestCreateInput {
	const { goal, servers: _servers, ...task } = taskInput(draft.task);
	const target: SponsoredQuestTarget =
		draft.target === "creator"
			? { kind: "creator" }
			: { kind: "server", serverId: draft.target };
	return {
		description: draft.description.trim(),
		durationDays: wholeNumber(draft.days) ?? 0,
		goal,
		rewardCents: (wholeNumber(draft.reward) ?? 0) * 100,
		slots: wholeNumber(draft.slots) ?? 0,
		target,
		task,
	};
}

// The form that edits a campaign (titantf/titan#2089): what staff typed so far,
// and how it goes to the API.
import type {
	FactoryGoal,
	FactoryReward,
	FactorySetDetail,
	FactoryStep,
} from "@hype/contracts/challenge-factory";
import type { ChallengeCompletion } from "@hype/contracts/challenges";

import { type Goal, goalBody } from "./objective-fields";
import type { PickedReward } from "./reward-items";
import { toRewards } from "./shared";

export interface StepDraft {
	completion: ChallengeCompletion | null;
	description: string;
	/** Players who finished it: such a step stays. */
	finished: number;
	/** What it asks for now; none on a new step. */
	goals: FactoryGoal[];
	id?: string;
	key: string;
	name: string;
	/** The goal that replaces `goals`; null: they stay. */
	newGoal: Goal | null;
	/** Empty: it counts at once. */
	opensAfterHours: string;
	/** The amount of each of `goals`. */
	points: string[];
	rewards: PickedReward[];
}

export interface SetDraft {
	description: string;
	name: string;
	newPlayersOnly: boolean;
	rewardRequirement: string;
	rewards: PickedReward[];
	steps: StepDraft[];
	version: string;
}

const picked = ({
	itemId,
	quantity,
	...item
}: FactoryReward): PickedReward => ({
	item: { ...item, id: itemId, legacyItemId: null },
	quantity,
});

const stepDraft = (step: FactoryStep): StepDraft => ({
	completion: step.completion,
	description: step.description,
	finished: step.finished,
	goals: step.goals,
	id: step.id,
	key: step.id,
	name: step.name,
	newGoal: null,
	opensAfterHours: step.opensAfterHours ? String(step.opensAfterHours) : "",
	points: step.goals.map((goal) => String(goal.points)),
	rewards: step.rewards.map(picked),
});

export const draftOf = (set: FactorySetDetail): SetDraft => ({
	description: set.description,
	name: set.name,
	newPlayersOnly: set.newPlayersOnly,
	rewardRequirement: String(set.rewardRequirement),
	rewards: set.rewards.map(picked),
	steps: set.steps.map(stepDraft),
	version: set.version,
});

/** An empty step at the end of the campaign, with its goal still to pick. */
export const blankStep = (key: string, goal: Goal): StepDraft => ({
	completion: null,
	description: "",
	finished: 0,
	goals: [],
	key,
	name: "",
	newGoal: goal,
	opensAfterHours: "",
	points: [],
	rewards: [],
});

/** The goal a step has now, as a start for a new one. */
export const goalFrom = (
	{ completion, goals, key, points }: StepDraft,
	firstModule: string
): Goal => ({
	completion: completion ?? "all",
	rows: goals.map((goal, i) => ({
		key: `${key}-goal-${i}`,
		lawModuleId: goal.lawModuleId || firstModule,
		map: goal.map,
		name: goal.name,
		parameters: goal.parameters,
		points: points[i] ?? String(goal.points),
	})),
});

/** What a goal counts, in one line: "kill, scout, on mvm_decoy". */
export const goalWords = ({ code, map, parameters }: FactoryGoal): string =>
	[code || "Module is gone", parameters, map ? `on ${map}` : ""]
		.filter(Boolean)
		.join(", ");

const whole = (text: string) => Math.floor(Number(text)) || 0;

/** The form as `PUT /api/challenges/factory/sets/:id/content` takes it. */
export const editBody = (draft: SetDraft) => ({
	description: draft.description,
	name: draft.name,
	newPlayersOnly: draft.newPlayersOnly,
	rewardRequirement: whole(draft.rewardRequirement),
	rewards: toRewards(draft.rewards),
	steps: draft.steps.map((step) => ({
		description: step.description,
		goal: step.newGoal ? goalBody(step.newGoal) : null,
		...(step.id && { id: step.id }),
		name: step.name,
		opensAfterHours: whole(step.opensAfterHours) || null,
		points: step.newGoal ? [] : step.points.map(whole),
		rewards: toRewards(step.rewards),
	})),
	version: draft.version,
});

/** There is something to save. */
export const isChanged = (draft: SetDraft, set: FactorySetDetail): boolean =>
	JSON.stringify(editBody(draft)) !== JSON.stringify(editBody(draftOf(set)));

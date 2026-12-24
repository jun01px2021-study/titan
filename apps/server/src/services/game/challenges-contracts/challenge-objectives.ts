// Challenges that ask for several things (titantf/titan#248). Such a challenge
// has two or more `objectives`, each with its own module, rules and goal, and
// no module of its own. Its `points` is how many of them finish it (all, or
// one) and the player's `progress` how many are done, so completion, packs and
// leaderboards read it like any other. The points of each objective are in
// `UserChallenge.objectiveProgress`, by its place in the list.
import type {
	ChallengeCompletion,
	HubObjective,
} from "@hype/contracts/challenges";
import type { mongoose } from "@hype/db";
import type { ChallengesSection } from "@hype/game-contract";

import { stepRules } from "../../challenges/step-rules";
import { challengeLaw } from "./bot-tasks";
import type { LawSource } from "./law";

/** An objective as stored; its text and rules are read like a challenge's. */
export interface StoredObjective extends LawSource {
	lawModuleId?: mongoose.Types.ObjectId | null;
	name: string;
	points: number;
}

/** What a challenge with several objectives adds to its row. */
export interface WithObjectives {
	completion?: string | null;
	objectives?: StoredObjective[] | null;
}

/** The fields of `WithObjectives`, for a projection. */
export const OBJECTIVE_FIELDS = { completion: 1, objectives: 1 } as const;

const whole = (value: number | null | undefined) =>
	Math.max(0, Math.floor(value ?? 0));

/** Its objectives, in order; empty for a challenge with one module. */
export const objectivesOf = (challenge: WithObjectives): StoredObjective[] =>
	challenge.objectives ?? [];

export const completionOf = (challenge: WithObjectives): ChallengeCompletion =>
	challenge.completion === "any" ? "any" : "all";

export const objectiveGoal = (objective: StoredObjective): number =>
	Math.max(1, whole(objective.points));

/** How many objectives finish the challenge: its `points`. */
export const objectivesNeeded = (
	completion: ChallengeCompletion,
	count: number
): number => (completion === "any" ? Math.min(1, count) : count);

/** The player's points per objective, each capped at its goal. */
export const objectiveProgress = (
	challenge: WithObjectives,
	saved: readonly (number | null)[] | null | undefined
): number[] =>
	objectivesOf(challenge).map((objective, n) =>
		Math.min(objectiveGoal(objective), whole(saved?.[n]))
	);

/** How many objectives are done with `progress` points per objective. */
export const objectivesDone = (
	challenge: WithObjectives,
	progress: readonly number[]
): number =>
	objectivesOf(challenge).filter(
		(objective, n) => (progress[n] ?? 0) >= objectiveGoal(objective)
	).length;

/** Every law module a challenge counts with: its own or its objectives'. */
export const lawModulesOf = (
	challenge: WithObjectives & Pick<StoredObjective, "lawModuleId">
) => [
	challenge.lawModuleId,
	...objectivesOf(challenge).map((objective) => objective.lawModuleId),
];

type Item = ChallengesSection["items"][number];

/** The objectives of a snapshot item; nothing for a challenge with one module. */
export function sectionObjectives(
	challenge: WithObjectives,
	saved: readonly (number | null)[] | null | undefined,
	modules: ReadonlyMap<string, string>,
	nameBytes: number
): Pick<Item, "completion" | "objectives"> {
	const objectives = objectivesOf(challenge);
	if (objectives.length === 0) {
		return {};
	}
	const progress = objectiveProgress(challenge, saved);
	return {
		completion: completionOf(challenge),
		objectives: objectives.map((objective, n) => {
			const module = modules.get(String(objective.lawModuleId)) ?? "";
			const law = challengeLaw(objective, module, nameBytes);
			return {
				filter: law.filter,
				goal: objectiveGoal(objective),
				module,
				name: law.name,
				progress: progress[n] ?? 0,
			};
		}),
	};
}

/** The same for the Campaign page. A finished "all" challenge has them full. */
export function hubObjectives(
	challenge: WithObjectives,
	saved: readonly (number | null)[] | null | undefined,
	modules: ReadonlyMap<string, string>,
	completed: boolean
): { completion?: ChallengeCompletion; objectives?: HubObjective[] } {
	const objectives = objectivesOf(challenge);
	if (objectives.length === 0) {
		return {};
	}
	const completion = completionOf(challenge);
	const full = completed && completion === "all";
	const progress = objectiveProgress(challenge, saved);
	return {
		completion,
		objectives: objectives.map((objective, n) => {
			const module = modules.get(String(objective.lawModuleId)) ?? "";
			const { filter, name } = challengeLaw(objective, module);
			const goal = objectiveGoal(objective);
			return {
				goal,
				name,
				progress: full ? goal : (progress[n] ?? 0),
				rules: stepRules({ filter }),
			};
		}),
	};
}

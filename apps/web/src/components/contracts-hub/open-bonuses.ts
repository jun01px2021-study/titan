// The bonuses a player gives up by turning a contract in now (#1795).
import { describeRule } from "./law-words";
import type { HubContract } from "./types";

export interface OpenBonus {
	bonusCents: number;
	goal: number;
	id: string;
	progress: number;
	title: string;
}

/** Bonus tasks that pay credits and can still be finished at `nowMs`. */
export function openBonuses(contract: HubContract, nowMs: number): OpenBonus[] {
	const { deadline, tasks } = contract;
	if (deadline !== null && Date.parse(deadline) <= nowMs) {
		return [];
	}
	return tasks.flatMap(({ bonusCents, goal, id, label, progress, rule }) =>
		bonusCents && progress < goal
			? [
					{
						bonusCents,
						goal,
						id,
						progress,
						title: label ?? describeRule(rule, goal).sentence,
					},
				]
			: []
	);
}

// The steps of a Workshop contract (#1003): its tasks, built and checked by
// ./law, plus the ones that are a bonus. `bonus` is saved in the `data` of a
// task and copied to every run with it, so a run keeps what its contract said
// when it was taken, and tasks without it are needed, as before. `bonusCents`
// (#1795) goes the same way: the credits the bonus pays at the turn-in.
import {
	type PlayerContractCreateInput,
	playerContractStepsProblem,
} from "@hype/contracts/player-contracts";

import { contractInvalid } from "./errors";
import { type BuiltTask, buildTasks } from "./law";

export type BuiltStep = BuiltTask & {
	data: BuiltTask["data"] & { bonus?: true; bonusCents?: number };
};

export async function buildSteps(
	input: PlayerContractCreateInput["tasks"],
	runLimitHours: number
): Promise<BuiltStep[]> {
	const problem = playerContractStepsProblem(input);
	if (problem) {
		throw contractInvalid(problem, "tasks");
	}
	const stray = input.findIndex((t) => t.bonusCents && !t.bonus);
	if (stray !== -1) {
		throw contractInvalid(
			`Task ${stray + 1}: only a bonus has its own credits.`,
			"tasks"
		);
	}
	// The game shows the name, so it has to say that a step is a bonus.
	const tasks = await buildTasks(input, runLimitHours);
	return tasks.map((t, i) => {
		const step = input[i];
		if (!step?.bonus) {
			return t;
		}
		const { bonusCents } = step;
		return {
			...t,
			data: {
				...t.data,
				bonus: true as const,
				...(bonusCents ? { bonusCents } : {}),
			},
		};
	});
}

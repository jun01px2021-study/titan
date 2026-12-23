// Bonus steps of a contract (#1003), saved in the `data` of the run's tasks
// (services/player-contracts/steps.ts): the contract is done without them. A
// contract without a bonus needs every task, as before. titan-contracts skips
// the same steps (Progress_GoalReached), this side decides. The order of steps
// is in services/player-contracts/targets.ts (taskWaits).

interface StepTask {
	data?: unknown;
	goal?: number | null;
}

export const isBonus = (task: StepTask): boolean =>
	(task.data as { bonus?: unknown } | null | undefined)?.bonus === true;

/** Is every task that is no bonus at its goal? */
export const stepsComplete = (
	tasks: readonly StepTask[],
	progress: readonly number[]
): boolean =>
	tasks.every(
		(t, i) => isBonus(t) || (progress[i] ?? 0) >= Math.max(0, t.goal ?? 0)
	);

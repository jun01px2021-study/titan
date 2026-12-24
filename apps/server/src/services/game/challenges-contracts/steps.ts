// Bonus steps of a contract (#1003), saved in the `data` of the run's tasks
// (services/player-contracts/steps.ts): the contract is done without them. A
// contract without a bonus needs every task, as before. titan-contracts skips
// the same steps (Progress_GoalReached), this side decides. The order of steps
// is in services/player-contracts/targets.ts (taskWaits).

interface StepTask {
	data?: unknown;
	goal?: number | null;
	progress?: number | null;
}

export const isBonus = (task: StepTask): boolean =>
	(task.data as { bonus?: unknown } | null | undefined)?.bonus === true;

/** Cents a bonus step pays on top of the reward (#1795), 0 for any other step. */
export const bonusCentsOf = (task: StepTask): number => {
	const cents = (task.data as { bonusCents?: unknown } | null | undefined)
		?.bonusCents;
	return isBonus(task) && Number.isSafeInteger(cents)
		? Math.max(0, cents as number)
		: 0;
};

/** Is the saved progress of a step at its goal? */
export const stepDone = ({ goal, progress }: StepTask): boolean =>
	(progress ?? 0) >= Math.max(1, goal ?? 0);

/** Cents the finished bonus steps of a run pay at its turn-in. */
export const earnedBonusCents = (tasks: readonly StepTask[]): number =>
	tasks.reduce((sum, t) => sum + (stepDone(t) ? bonusCentsOf(t) : 0), 0);

/** Is every task that is no bonus at its goal? */
export const stepsComplete = (
	tasks: readonly StepTask[],
	progress: readonly number[]
): boolean =>
	tasks.every(
		(t, i) => isBonus(t) || (progress[i] ?? 0) >= Math.max(0, t.goal ?? 0)
	);

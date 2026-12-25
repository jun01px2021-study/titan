// The settings of what the hunts do by themselves (#2027) while staff type
// them, and how they become the body the API takes.
import type { HuntItem, HuntRunView } from "@hype/contracts/hunt";
import {
	HUNT_RUN_LIMITS,
	type HuntSettings,
	huntSettingsInputSchema,
} from "@hype/contracts/hunt-run";

export type RunNumber = Exclude<keyof typeof HUNT_RUN_LIMITS, "queue">;

/** Numbers stay text while they are typed. */
export type RunDraft = Record<RunNumber, string> & {
	auto: boolean;
	queue: HuntItem[];
	returns: boolean;
};

export const runDraftOf = (run: HuntRunView): RunDraft => ({
	auto: run.auto,
	lengthDays: String(run.lengthDays),
	newHolderHours: String(run.newHolderHours),
	queue: run.queue,
	restDays: String(run.restDays),
	returnDays: String(run.returnDays),
	returns: run.returns,
	warnDays: String(run.warnDays),
});

const WHOLE = /^\d{1,4}$/u;

/** The number typed for `field`; null when it is none or out of its limits. */
export function runNumber(field: RunNumber, text: string): number | null {
	const { max, min } = HUNT_RUN_LIMITS[field];
	const value = WHOLE.test(text.trim()) ? Number(text) : Number.NaN;
	return value >= min && value <= max ? value : null;
}

/** Is the number typed for `field` wrong? The notice comes before the return. */
export function runNumberWrong(draft: RunDraft, field: RunNumber): boolean {
	const value = runNumber(field, draft[field]);
	if (value === null) {
		return true;
	}
	const back = runNumber("returnDays", draft.returnDays);
	return field === "warnDays" && back !== null && value >= back;
}

/** The settings to save; null while a number is wrong. */
export function runInputOf(draft: RunDraft): HuntSettings | null {
	const { success, data } = huntSettingsInputSchema.safeParse({
		auto: draft.auto,
		lengthDays: runNumber("lengthDays", draft.lengthDays),
		newHolderHours: runNumber("newHolderHours", draft.newHolderHours),
		queue: draft.queue.map(({ itemId }) => itemId),
		restDays: runNumber("restDays", draft.restDays),
		returnDays: runNumber("returnDays", draft.returnDays),
		returns: draft.returns,
		warnDays: runNumber("warnDays", draft.warnDays),
	});
	return success ? data : null;
}

/** Would saving `next` change nothing? */
export function sameRun(next: HuntSettings, run: HuntRunView): boolean {
	const now = runInputOf(runDraftOf(run));
	return now !== null && JSON.stringify(now) === JSON.stringify(next);
}

/** The queue with the prize at `index` moved by `step` places. */
export function movedPrize(
	queue: readonly HuntItem[],
	index: number,
	step: -1 | 1
): HuntItem[] {
	const item = queue[index];
	const rest = queue.filter((_, place) => place !== index);
	return item ? rest.toSpliced(index + step, 0, item) : rest;
}

/** The prizes that can join the queue: free ones, and any just taken out. */
export function addablePrizes(
	draft: Pick<RunDraft, "queue">,
	run: Pick<HuntRunView, "queue">,
	prizes: readonly HuntItem[]
): HuntItem[] {
	const inQueue = new Set(draft.queue.map(({ itemId }) => itemId));
	const free = new Map(
		[...run.queue, ...prizes].map((item) => [item.itemId, item])
	);
	return [...free.values()].filter(({ itemId }) => !inQueue.has(itemId));
}

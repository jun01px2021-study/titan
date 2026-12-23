// Undo and redo for the Mission Maker (#1618). Every step keeps the mission
// as it was; missions share what did not change, so a long history is small.

import type { Mission } from "./mission";

/** Steps kept; older ones are forgotten. */
const MAX_STEPS = 200;

export interface History<T> {
	future: readonly T[];
	past: readonly T[];
	present: T;
	/** The stretch of typing the last step belongs to; null for other changes. */
	typing: number | null;
}

export const startHistory = <T>(present: T): History<T> => ({
	future: [],
	past: [],
	present,
	typing: null,
});

/**
 * The history with one more change. Changes of the same stretch of typing
 * are one step.
 */
export function record<T>(
	history: History<T>,
	next: T,
	typing: number | null = null
): History<T> {
	if (next === history.present) {
		return history;
	}
	const goesOn = typing !== null && typing === history.typing;
	return {
		future: [],
		past: goesOn
			? history.past
			: [...history.past, history.present].slice(-MAX_STEPS),
		present: next,
		typing,
	};
}

/** One step back; the same history when there is none. */
export function undo<T>(history: History<T>): History<T> {
	const [before] = history.past.slice(-1);
	return before === undefined
		? history
		: {
				future: [history.present, ...history.future],
				past: history.past.slice(0, -1),
				present: before,
				typing: null,
			};
}

/** One step forward again; the same history when there is none. */
export function redo<T>(history: History<T>): History<T> {
	const [after, ...future] = history.future;
	return after === undefined
		? history
		: {
				future,
				past: [...history.past, history.present],
				present: after,
				typing: null,
			};
}

/**
 * The wave to have open after a step, so the change is in sight: the open one
 * if it changed or nothing did, else the first that changed.
 */
export function waveAfterStep(
	before: Mission,
	after: Mission,
	open: string | undefined
): string | undefined {
	const old = new Map(before.waves.map((wave) => [wave.id, wave]));
	const changed = after.waves.filter((wave) => old.get(wave.id) !== wave);
	if (changed.some((wave) => wave.id === open)) {
		return open;
	}
	const [first] = changed;
	if (first) {
		return first.id;
	}
	if (after.waves.some((wave) => wave.id === open)) {
		return open;
	}
	const at = before.waves.findIndex((wave) => wave.id === open);
	return after.waves[Math.min(at, after.waves.length - 1)]?.id;
}

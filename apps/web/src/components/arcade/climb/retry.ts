/**
 * When something the Climb could not load may be asked for again: after a
 * short pause that doubles with every failure in a row, so a slow or broken
 * connection is not asked every frame, and a map comes back by itself once
 * the connection does.
 */

const FIRST_MS = 2000;
const LONGEST_MS = 30_000;

export interface Retry {
	/** It loaded: the next failure starts from the short pause again. */
	clear: (key: string) => void;
	/** Whether `key` may be asked for now. */
	due: (key: string) => boolean;
	/** It did not load; `forGood` when asking again can't help. */
	failed: (key: string, forGood?: boolean) => void;
}

export function createRetry(
	now: () => number = () => performance.now()
): Retry {
	const waits = new Map<string, { failures: number; until: number }>();
	return {
		clear(key) {
			waits.delete(key);
		},
		due: (key) => now() >= (waits.get(key)?.until ?? 0),
		failed(key, forGood = false) {
			const failures = (waits.get(key)?.failures ?? 0) + 1;
			const pause = Math.min(LONGEST_MS, FIRST_MS * 2 ** (failures - 1));
			waits.set(key, {
				failures,
				until: forGood ? Number.POSITIVE_INFINITY : now() + pause,
			});
		},
	};
}

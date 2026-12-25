// One browser timer for many queries (titantf/titan#1459).
//
// Every useQuery() on a page keeps two timers of its own: when its answer is
// old, and when to ask again. All of them are stopped and started anew each
// time the query changes. A shop page has the viewer's query in every card, a
// few hundred times over, and on a slow phone those calls alone took seconds.
// Timers that end at about the same moment now share one browser timer.
import type { TimeoutProvider } from "@tanstack/react-query";

/** Timers that end within this long of each other are one. */
const SLOT_MS = 50;
/** A shorter wait is somebody waiting: it keeps a timer of its own. */
const SHARED_FROM_MS = 1000;

/** The browser's timers; a test gives its own. */
export interface TimerClock {
	clearInterval: (id: number) => void;
	clearTimeout: (id: number) => void;
	/** Milliseconds that never go back. */
	now: () => number;
	/** Told of an error in a callback, so that the others still run. */
	onError: (error: unknown) => void;
	setInterval: (run: () => void, ms: number) => number;
	setTimeout: (run: () => void, ms: number) => number;
}

const browserClock: TimerClock = {
	clearInterval: (id) => window.clearInterval(id),
	clearTimeout: (id) => window.clearTimeout(id),
	now: () => performance.now(),
	onError: (error) => window.reportError(error),
	setInterval: (run, ms) => window.setInterval(run, ms),
	setTimeout: (run, ms) => window.setTimeout(run, ms),
};

/** One browser timer and everybody who waits for it. */
interface Group {
	stop: () => void;
	waiting: Map<number, () => void>;
}

/**
 * Timers for TanStack Query. A shared timeout ends up to 50 ms late and never
 * early: a query that looks too early finds its answer still fresh and does
 * not look again.
 */
export function sharedTimers(
	clock: TimerClock = browserClock
): TimeoutProvider<number> {
	const groups = new Map<string, Group>();
	const groupOf = new Map<number, Group>();
	// Below zero, so they are never a browser timer's id.
	let lastId = 0;

	const runAll = (group: Group) => {
		// A callback may stop others of its group: the map leaves them out.
		for (const run of group.waiting.values()) {
			try {
				run();
			} catch (error) {
				clock.onError(error);
			}
		}
	};

	const join = (key: string, start: (group: Group) => () => void) => {
		let group = groups.get(key);
		if (!group) {
			const made: Group = { stop: () => undefined, waiting: new Map() };
			const stopTimer = start(made);
			made.stop = () => {
				stopTimer();
				groups.delete(key);
			};
			groups.set(key, made);
			group = made;
		}
		return group;
	};

	const add = (group: Group, run: () => void): number => {
		lastId -= 1;
		group.waiting.set(lastId, run);
		groupOf.set(lastId, group);
		return lastId;
	};

	/** True when the id was a shared one. */
	const leave = (id: number): boolean => {
		const group = groupOf.get(id);
		if (group) {
			groupOf.delete(id);
			group.waiting.delete(id);
			if (group.waiting.size === 0) {
				group.stop();
			}
		}
		return id < 0;
	};

	return {
		clearInterval: (id) => {
			if (id !== undefined && !leave(id)) {
				clock.clearInterval(id);
			}
		},
		clearTimeout: (id) => {
			if (id !== undefined && !leave(id)) {
				clock.clearTimeout(id);
			}
		},
		setInterval: (run, ms) => {
			if (ms < SHARED_FROM_MS) {
				return clock.setInterval(run, ms);
			}
			const slot = Math.floor(clock.now() / SLOT_MS);
			const group = join(`every-${ms}-${slot}`, (made) => {
				const timer = clock.setInterval(() => runAll(made), ms);
				return () => clock.clearInterval(timer);
			});
			return add(group, run);
		},
		setTimeout: (run, ms) => {
			if (ms < SHARED_FROM_MS) {
				return clock.setTimeout(run, ms);
			}
			const now = clock.now();
			const due = Math.ceil((now + ms) / SLOT_MS) * SLOT_MS;
			const group = join(`at-${due}`, (made) => {
				const timer = clock.setTimeout(
					() => {
						groups.delete(`at-${due}`);
						runAll(made);
						for (const id of made.waiting.keys()) {
							groupOf.delete(id);
						}
					},
					// Rounded up: a browser may end a timer a fraction early.
					Math.ceil(due - now) + 1
				);
				return () => clock.clearTimeout(timer);
			});
			return add(group, run);
		},
	};
}

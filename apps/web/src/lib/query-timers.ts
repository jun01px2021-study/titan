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

/**
 * The browser's timers; a test gives its own. `clear` stops both kinds: a
 * browser keeps timeouts and intervals in one list.
 */
export interface TimerClock {
	clear: (id: number) => void;
	/** Milliseconds that never go back. */
	now: () => number;
	/** Told of an error in a callback, so that the others still run. */
	onError: (error: unknown) => void;
	setInterval: (run: () => void, ms: number) => number;
	setTimeout: (run: () => void, ms: number) => number;
}

const browserClock: TimerClock = {
	clear: (id) => window.clearTimeout(id),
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
 * not look again. In every page's first load, so it is kept small.
 */
export function sharedTimers(
	clock: TimerClock = browserClock
): TimeoutProvider<number> {
	const groups = new Map<string, Group>();
	const groupOf = new Map<number, Group>();
	// Below zero, so they are never a browser timer's id.
	let lastId = 0;

	const add = (repeats: boolean, run: () => void, ms: number): number => {
		const start = repeats ? clock.setInterval : clock.setTimeout;
		if (ms < SHARED_FROM_MS) {
			return start(run, ms);
		}
		const now = clock.now();
		const due = Math.ceil((now + ms) / SLOT_MS) * SLOT_MS;
		const key = `${repeats && ms}@${due}`;
		let group = groups.get(key);
		if (!group) {
			const waiting: Group["waiting"] = new Map();
			const end = () => {
				if (!repeats) {
					groups.delete(key);
				}
				// A callback may stop others of its group: the map leaves them out.
				for (const [id, each] of waiting) {
					if (!repeats) {
						groupOf.delete(id);
					}
					try {
						each();
					} catch (error) {
						clock.onError(error);
					}
				}
			};
			// Rounded up: a browser may end a timer a fraction early.
			const timer = start(end, repeats ? ms : Math.ceil(due - now) + 1);
			group = {
				stop: () => {
					clock.clear(timer);
					groups.delete(key);
				},
				waiting,
			};
			groups.set(key, group);
		}
		lastId -= 1;
		group.waiting.set(lastId, run);
		groupOf.set(lastId, group);
		return lastId;
	};

	const clear = (id = 0) => {
		const group = groupOf.get(id);
		if (group) {
			groupOf.delete(id);
			group.waiting.delete(id);
			if (group.waiting.size === 0) {
				group.stop();
			}
		} else if (id > 0) {
			clock.clear(id);
		}
	};

	return {
		clearInterval: clear,
		clearTimeout: clear,
		setInterval: (run, ms) => add(true, run, ms),
		setTimeout: (run, ms) => add(false, run, ms),
	};
}

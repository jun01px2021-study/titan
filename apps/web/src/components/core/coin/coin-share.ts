// The pure part of drawing the live coins (coin-runtime.ts): which of them
// show the same frame, how often to draw, and work cut up for idle time.

/** About 30 frames a second is plenty for a steady turn. */
const FRAME_MS = 1000 / 30;
/** Drawing may take at most this part of the time between two frames... */
const MOST_SHARE = 0.1;
/** ...but the coins never move less than five times a second. */
const SLOWEST_MS = 200;
/** One piece of idle work, at most: half a frame at 60 a second. */
const SLICE_MS = 8;
/** On a page that is never idle, a piece still runs this often. */
const IDLE_TIMEOUT_MS = 300;

/** Milliseconds between two frames when one frame takes `cost` ms to draw. */
export function coinGap(cost: number): number {
	return Math.min(SLOWEST_MS, Math.max(FRAME_MS, cost / MOST_SHARE));
}

/**
 * Coins that show the same frame, group by group: the turning ones of one
 * kind and size all do, so it is rendered once for all of them. A coin with
 * a pose of its own is always alone.
 */
export function sameFrames<
	T extends { kind: string; pose: unknown; px: number },
>(coins: T[]): T[][] {
	const groups: T[][] = [];
	const turning = new Map<string, T[]>();
	for (const coin of coins) {
		const key = `${coin.kind}:${coin.px}`;
		const group = coin.pose ? undefined : turning.get(key);
		if (group) {
			group.push(coin);
			continue;
		}
		const first = [coin];
		groups.push(first);
		if (!coin.pose) {
			turning.set(key, first);
		}
	}
	return groups;
}

/** Runs `steps` until they are done or `now()` reaches `until`: true when done. */
export function runSlice(
	steps: Iterator<unknown>,
	until: number,
	now: () => number
): boolean {
	do {
		if (steps.next().done) {
			return true;
		}
	} while (now() < until);
	return false;
}

/** Runs `steps` a little at a time while the page has nothing else to do. */
export function inIdle(steps: Iterator<unknown>): Promise<void> {
	return new Promise((resolve, reject) => {
		const next = () => {
			if ("requestIdleCallback" in window) {
				window.requestIdleCallback(slice, { timeout: IDLE_TIMEOUT_MS });
			} else {
				setTimeout(slice, SLICE_MS);
			}
		};
		const slice = () => {
			try {
				const clock = () => performance.now();
				if (runSlice(steps, clock() + SLICE_MS, clock)) {
					resolve();
				} else {
					next();
				}
			} catch (error) {
				reject(error);
			}
		};
		next();
	});
}

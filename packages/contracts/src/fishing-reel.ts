/**
 * The fight on the line of The Old Pond: one pure engine that the page plays
 * and the server plays again from what the player pressed. Zod free.
 *
 * The page never says "I landed it". It sends the ticks on which the button
 * went down and up, in turn, and the server works out how that fight ended.
 * Twenty ticks a second; only whole ticks, plain sums and Math.imul, so a phone
 * and the server get the same numbers.
 */

export const REEL_TICK_MS = 50;

const LIMIT_TICKS = 480;
const LIMIT_CALM_TICKS = 720;
const SECOND_TICKS = 1000 / REEL_TICK_MS;

export const REEL = {
	/** Line out at the strike; the catch is landed at 0. */
	line: 100,
	/** The catch can swim this far out, no further. */
	lineMax: 130,
	/** The tension the line snaps at. */
	snap: 100,
	/** A slack line this many ticks long and the hook falls out. */
	slackTicks: 24,
	tension: 35,
	/** Presses and releases one hand can make in a second. */
	togglesPerSecond: 16,
} as const;

export type ReelEnd = "landed" | "slipped" | "snapped" | "tired";

/** What the page is told about the fight when the strike hooks. */
export interface ReelSetup {
	/** A calm line pulls softer and gives more time. */
	calm: boolean;
	/** How hard it fights, 1 to 5. */
	pull: number;
	/** Seed of its runs, 32 bits. */
	seed: number;
}

export interface ReelState {
	end: ReelEnd | null;
	/** Whether the button is down. */
	held: boolean;
	line: number;
	/** Whether the catch is running: let go. */
	running: boolean;
	/** Ticks the line has been slack. */
	slack: number;
	tension: number;
	tick: number;
}

/** Ticks a fight may last. */
export const reelLimit = (calm: boolean): number =>
	calm ? LIMIT_CALM_TICKS : LIMIT_TICKS;

/** mulberry32: a small seeded generator, the same on every machine. */
function mulberry(seed: number): () => number {
	let a = Math.trunc(seed);
	return () => {
		// biome-ignore-start lint/suspicious/noBitwiseOperators: mulberry32 is 32 bit integer math
		a = Math.trunc(a + 0x6d_2b_79_f5);
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
		return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
		// biome-ignore-end lint/suspicious/noBitwiseOperators: mulberry32 is 32 bit integer math
	};
}

/** Tick by tick, whether the catch runs or rests. It starts with a rest. */
export function reelRuns(setup: ReelSetup): boolean[] {
	const next = mulberry(setup.seed);
	const ticks = reelLimit(setup.calm) + 1;
	const runs: boolean[] = [];
	let running = false;
	while (runs.length < ticks) {
		const length = running
			? 14 + Math.floor(next() * 18)
			: 16 + Math.floor(next() * 24);
		for (let i = 0; i < length && runs.length < ticks; i += 1) {
			runs.push(running);
		}
		running = !running;
	}
	return runs;
}

export const reelStart = (): ReelState => ({
	end: null,
	held: false,
	line: REEL.line,
	running: false,
	slack: 0,
	tension: REEL.tension,
	tick: 0,
});

/** How fast the tension moves in one tick. */
function tensionStep(setup: ReelSetup, held: boolean, running: boolean) {
	if (held) {
		const up = running ? 1.5 + 0.3 * setup.pull : 0.8;
		return setup.calm ? up * 0.5 : up;
	}
	const down = running ? 1.8 : 2.4;
	return setup.calm ? -down * 0.6 : -down;
}

/** How much line comes in (below 0) or goes out in one tick. */
function lineStep(setup: ReelSetup, held: boolean, running: boolean) {
	if (held) {
		return running ? 0.08 * setup.pull - 0.6 : -1;
	}
	return running ? 0.1 + 0.05 * setup.pull : 0;
}

function endOf(state: Omit<ReelState, "end">, setup: ReelSetup) {
	if (state.tension >= REEL.snap) {
		return "snapped";
	}
	if (state.line <= 0) {
		return "landed";
	}
	if (state.slack >= REEL.slackTicks) {
		return "slipped";
	}
	return state.tick >= reelLimit(setup.calm) ? "tired" : null;
}

/** One tick further, with the button down or up. A finished fight stands still. */
export function reelStep(
	setup: ReelSetup,
	runs: readonly boolean[],
	state: ReelState,
	held: boolean
): ReelState {
	if (state.end) {
		return state;
	}
	const tick = state.tick + 1;
	const running = runs[tick] ?? false;
	const tension = Math.max(
		0,
		state.tension + tensionStep(setup, held, running)
	);
	const next = {
		held,
		line: Math.min(REEL.lineMax, state.line + lineStep(setup, held, running)),
		running,
		slack: tension === 0 ? state.slack + 1 : 0,
		tension,
		tick,
	};
	return { ...next, end: endOf(next, setup) };
}

/**
 * Whether a hand could press or let go on `tick` after `toggles`: once a tick,
 * and not faster than the limit in any second. The page asks the same, so an
 * honest fight is never refused.
 */
export function mayToggle(toggles: readonly number[], tick: number): boolean {
	const last = toggles.at(-1) ?? 0;
	const oldest = toggles.at(-REEL.togglesPerSecond) ?? Number.NEGATIVE_INFINITY;
	return tick > last && tick - oldest >= SECOND_TICKS;
}

/** Most toggles a fight can hold (the request's size limit). */
export const REEL_TOGGLES_MAX =
	(LIMIT_CALM_TICKS / SECOND_TICKS) * REEL.togglesPerSecond;

/**
 * Plays the fight from the ticks the button changed on: down, up, down and so
 * on. Null when no hand could have pressed like that, or when presses go on
 * after the fight was over.
 */
export function reelReplay(
	setup: ReelSetup,
	toggles: readonly number[]
): ReelState | null {
	for (let i = 0; i < toggles.length; i += 1) {
		if (!mayToggle(toggles.slice(0, i), toggles[i] ?? 0)) {
			return null;
		}
	}
	const runs = reelRuns(setup);
	let state = reelStart();
	let at = 0;
	while (!state.end) {
		const pressed = toggles[at] === state.tick + 1;
		if (pressed) {
			at += 1;
		}
		state = reelStep(setup, runs, state, pressed ? !state.held : state.held);
	}
	return at === toggles.length ? state : null;
}

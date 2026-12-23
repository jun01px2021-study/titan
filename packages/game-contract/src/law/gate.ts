// Stateful LAW gate (reference): the legacy `onelife` / `oneround` / `timer` /
// `stimer` filter parts, as the plugins evaluate them in
// include/titan/lawextra.inc (`Law_StateAccept`), and the mission time limit.
import type { LawFilter } from "./filter-schema";

/**
 * Reference of the `maxDuration` part (`Law_TaskMatches` and `Law_WhyNot` in
 * include/titan/law/): `extra` is the additional value of the law event, for
 * `complete_mission` the mission's seconds or -1 when they are unknown.
 */
export function lawDurationMatches(
	filter: Pick<LawFilter, "maxDuration">,
	code: string,
	extra: number
): boolean {
	if (filter.maxDuration === undefined) {
		return true;
	}
	return (
		code === "complete_mission" && extra > 0 && extra <= filter.maxDuration
	);
}

/** Stateful filter parts of an objective (legacy `onelife`/`oneround`/`timer`/`stimer`). */
export interface LawGate {
	startCount?: number;
	startSeconds?: number;
	streakMax?: number;
	timerCount?: number;
	timerSeconds?: number;
}

export interface LawGateState {
	counter: number;
	startCounter: number;
	startRan: boolean;
	timerCounter: number;
	timerStart: number;
}

export const newLawGateState = (): LawGateState => ({
	counter: 0,
	startCounter: 0,
	startRan: false,
	timerCounter: 0,
	timerStart: 0,
});

function streakAccept(gate: LawGate, st: LawGateState, points: number) {
	if (gate.streakMax === undefined) {
		return true;
	}
	st.counter += points;
	return st.counter > gate.streakMax;
}

function timerAccept(
	gate: LawGate,
	st: LawGateState,
	points: number,
	now: number
) {
	const seconds = gate.timerSeconds ?? 0;
	if (seconds <= 0) {
		return true;
	}
	if (st.timerStart <= 0 || now - st.timerStart > seconds) {
		st.timerStart = now;
		st.timerCounter = 0;
	}
	st.timerCounter += points;
	return st.timerCounter > (gate.timerCount ?? 0);
}

function startTimerAccept(
	gate: LawGate,
	st: LawGateState,
	points: number,
	sinceStart: number
) {
	const seconds = gate.startSeconds ?? 0;
	if (seconds <= 0) {
		return true;
	}
	if (st.startRan || sinceStart > seconds) {
		return false;
	}
	st.startCounter += points;
	return st.startCounter > (gate.startCount ?? 0);
}

/**
 * Reference implementation of the in-game gate (`Law_StateAccept` in
 * include/titan/lawextra.inc, used by quests, challenges, contracts and the
 * community challenge alike). Legacy `Client_CheckLaw` rule: a streak counts
 * only the event that takes the counter PAST `streakMax` (then restarts), a
 * timer only the event past `timerCount` within `timerSeconds` (then
 * restarts), a start timer once per round when `startCount` is exceeded
 * within `startSeconds` of the round start. `now`/`roundStart` in seconds.
 *
 * Stacked parts (#1003): the event counts when it passes every part at once,
 * and only then do they all restart. A part that is ready waits for the others.
 */
export function lawStateAccept(
	gate: LawGate,
	st: LawGateState,
	points: number,
	now: number,
	roundStart: number
): boolean {
	// Every part updates its state (no short-circuit), like Law_StateAccept.
	const streak = streakAccept(gate, st, points);
	const timer = timerAccept(gate, st, points, now);
	const start = startTimerAccept(gate, st, points, now - roundStart);
	if (!(streak && timer && start)) {
		return false;
	}
	st.counter = 0;
	st.timerCounter = 0;
	st.timerStart = 0;
	st.startCounter = 0;
	st.startRan = (gate.startSeconds ?? 0) > 0;
	return true;
}

/**
 * The player spawned (`LawState_OnLife`, `Objective_OnSpawn`), for a gate whose
 * streak is a one-life one: the streak restarts, and with it the window of a
 * timer stacked on it, so that a set is made in one life AND within the time
 * (#1003).
 */
export function lawStateOnLife(gate: LawGate, st: LawGateState): void {
	if (gate.streakMax === undefined) {
		return;
	}
	st.counter = 0;
	st.timerCounter = 0;
	st.timerStart = 0;
}

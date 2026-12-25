/**
 * Smissmas Sleigh Run: how the server checks a finished run. The browser sends
 * where the player steered and when they threw, with the tick of each; the
 * server plays that on the same route through the same engine
 * (./sleigh-engine) and keeps only what comes out. A score the browser counted
 * is never read. Zod free, so the browser writes runs with these types.
 */
import {
	newSleighGame,
	steerSleigh,
	stepSleigh,
	throwLoad,
} from "./sleigh-engine";
import { SLEIGH, SLEIGH_LIMITS } from "./sleigh-rules";
import type { SleighGame } from "./sleigh-state";

/** What the player did, in whole numbers. */
export interface SleighMoves {
	/** Changes of course, one after another: tick, x and y in centimetres. */
	steers: number[];
	/** Throws, one after another: tick, and 0 for a present or 1 for coal. */
	throws: number[];
	/** How many ticks were played. */
	ticks: number;
}

export interface SleighResult {
	/** The highest combo of the run. */
	combo: number;
	delivered: number;
	finished: boolean;
	perfect: number;
	score: number;
}

export type SleighReject = "bad-move" | "out-of-order" | "too-long";

export type SleighReplay =
	| ({ ok: true; ticks: number } & SleighResult)
	| { ok: false; reason: SleighReject };

export const resultOf = (game: SleighGame): SleighResult => ({
	combo: game.mostCombo,
	delivered: game.delivered,
	finished: game.finished,
	perfect: game.perfect,
	score: game.score,
});

/** Whether the ticks of a list go up; every entry is `wide` numbers. */
function inOrder(list: readonly number[], wide: number, ticks: number) {
	let last = -1;
	for (let at = 0; at < list.length; at += wide) {
		const tick = list[at] as number;
		if (tick <= last || tick >= ticks) {
			return false;
		}
		last = tick;
	}
	return true;
}

/** Why these moves are no run at all, or null. */
export function checkMoves({
	steers,
	throws,
	ticks,
}: SleighMoves): SleighReject | null {
	if (ticks > SLEIGH_LIMITS.maxTicks) {
		return "too-long";
	}
	if (steers.length % 3 !== 0 || throws.length % 2 !== 0) {
		return "bad-move";
	}
	return inOrder(steers, 3, ticks) && inOrder(throws, 2, ticks)
		? null
		: "out-of-order";
}

/**
 * Plays the moves on the route of `seed`. A move counts on the tick it was
 * made, before that tick is played. A throw the sleigh could not make then
 * (nothing on board, too soon) does nothing, as in the browser.
 */
export function replaySleigh(seed: number, moves: SleighMoves): SleighReplay {
	const reason = checkMoves(moves);
	if (reason) {
		return { ok: false, reason };
	}
	const { steers, throws, ticks } = moves;
	const game = newSleighGame(seed);
	let steer = 0;
	let toss = 0;
	while (game.tick < ticks && game.phase !== "over") {
		if (steers[steer] === game.tick) {
			steerSleigh(
				game,
				(steers[steer + 1] as number) / 100,
				(steers[steer + 2] as number) / 100
			);
			steer += 3;
		}
		if (throws[toss] === game.tick) {
			throwLoad(game, throws[toss + 1] === 1 ? "coal" : "present");
			toss += 2;
		}
		stepSleigh(game);
	}
	return { ok: true, ticks: game.tick, ...resultOf(game) };
}

/** Milliseconds a run of this many ticks takes. */
export const sleighMs = (ticks: number): number => (ticks * 1000) / SLEIGH.rate;

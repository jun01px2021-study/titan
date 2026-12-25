/**
 * Smissmas Sleigh Run: a flight in this browser. It steps the shared engine
 * (@hype/contracts/sleigh-engine) sixty times a second, writes down every move
 * with its tick, which is all the server is sent, and hands the painter one
 * picture a frame. No React here.
 */
import {
	newSleighGame,
	steerSleigh,
	stepSleigh,
	throwLoad,
} from "@hype/contracts/sleigh-engine";
import { pilotMove } from "@hype/contracts/sleigh-pilot";
import type { SleighMoves } from "@hype/contracts/sleigh-replay";
import { SLEIGH, SLEIGH_LIMITS } from "@hype/contracts/sleigh-rules";
import type {
	SleighEvent,
	SleighGame,
	SleighLoad,
} from "@hype/contracts/sleigh-state";

import type { SleighShot } from "./sleigh-painter";

const TICK_S = 1 / SLEIGH.rate;
/** The most seconds one frame plays. A longer gap (a tab in the background, a
 * sleeping phone) is a pause, not a flight nobody saw. */
const MOST_S = 0.1;
/** Ticks between two changes of course that are written down. */
const STEER_EVERY = 2;
/** How far ahead of the sleigh a held key steers, in metres. */
const KEY_REACH = { x: 3.4, y: 2.2 } as const;
/** How long the end of a flight is shown before its result, in seconds. */
export const OUTRO_S = { lost: 2.2, tree: 4.6 } as const;

export interface SleighFlight {
	/** Where the player wants the sleigh, in metres. */
	aim: { x: number; y: number };
	/** Seconds not played yet: less than a tick. */
	carry: number;
	ended: number;
	events: SleighEvent[];
	game: SleighGame;
	/** The keys held: -1, 0 or 1 across and up. */
	keys: { x: number; y: number };
	/** Flown by the computer, behind the start button. */
	pilot: boolean;
	steered: { tick: number; x: number; y: number };
	steers: number[];
	throws: number[];
}

export function newFlight(seed: number, pilot = false): SleighFlight {
	const game = newSleighGame(seed);
	const { x, y } = game;
	return {
		aim: { x, y },
		carry: 0,
		ended: 0,
		events: [],
		game,
		keys: { x: 0, y: 0 },
		pilot,
		steered: { tick: -STEER_EVERY, x: 0, y: 0 },
		steers: [],
		throws: [],
	};
}

/** Steers to a place in the sky, in metres. */
export function aimAtSpot(flight: SleighFlight, x: number, y: number) {
	const { high, low, side } = SLEIGH.reach;
	flight.aim.x = Math.min(side, Math.max(-side, x));
	flight.aim.y = Math.min(high, Math.max(low, y));
}

/** Throws a load, and writes it down when the sleigh could. */
export function toss(flight: SleighFlight, load: SleighLoad): boolean {
	const { game, throws } = flight;
	const { length } = game.events;
	const { tick } = game;
	const thrown =
		throws.length < SLEIGH_LIMITS.maxThrows * 2 && throwLoad(game, load);
	// The next step clears the game's own list.
	flight.events.push(...game.events.slice(length));
	if (thrown) {
		throws.push(tick, load === "coal" ? 1 : 0);
	}
	return thrown;
}

function steer(flight: SleighFlight) {
	const { aim, game, keys, steered, steers } = flight;
	if (keys.x !== 0 || keys.y !== 0) {
		aimAtSpot(
			flight,
			keys.x === 0 ? aim.x : game.x + keys.x * KEY_REACH.x,
			keys.y === 0 ? aim.y : game.y + keys.y * KEY_REACH.y
		);
	}
	const x = Math.round(aim.x * 100);
	const y = Math.round(aim.y * 100);
	if (
		(x === steered.x && y === steered.y) ||
		game.tick - steered.tick < STEER_EVERY
	) {
		return;
	}
	flight.steered = { tick: game.tick, x, y };
	steerSleigh(game, x / 100, y / 100);
	steers.push(game.tick, x, y);
}

function playTick(flight: SleighFlight) {
	const { game } = flight;
	if (flight.pilot) {
		const move = pilotMove(game);
		if (move.steer) {
			steerSleigh(game, move.steer.x / 100, move.steer.y / 100);
		}
		if (move.toss) {
			toss(flight, move.toss);
		}
	} else {
		steer(flight);
	}
	stepSleigh(game);
	flight.events.push(...game.events);
}

const isOver = ({ phase }: SleighGame) => phase === "over";

/** Plays the time since the last frame; answers the picture of now. */
export function advance(flight: SleighFlight, seconds: number): SleighShot {
	const dt = Math.min(MOST_S, Math.max(0, seconds));
	const { game } = flight;
	if (isOver(game)) {
		flight.ended += dt;
		flight.carry = 0;
	} else {
		flight.carry += dt;
		while (flight.carry >= TICK_S && !isOver(game)) {
			flight.carry -= TICK_S;
			playTick(flight);
		}
	}
	const { events } = flight;
	flight.events = [];
	return { dt, ended: flight.ended, events, game, since: flight.carry };
}

/** Whether the end of the flight has been shown. */
export const isShown = ({ ended, game }: SleighFlight): boolean =>
	ended > (game.finished ? OUTRO_S.tree : OUTRO_S.lost);

/** What the server is sent. */
export const movesOf = ({
	game,
	steers,
	throws,
}: SleighFlight): SleighMoves => ({
	steers: [...steers],
	throws: [...throws],
	ticks: game.tick,
});

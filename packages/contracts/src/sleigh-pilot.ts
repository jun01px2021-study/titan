/**
 * Smissmas Sleigh Run flown by the computer: the sleigh behind the start
 * button, and the runs of the tests. It plays through the same moves as a
 * player and knows no more than the route ahead. Zod free.
 */
import type { SleighItem } from "./sleigh-course";
import {
	aimAt,
	landingZ,
	newSleighGame,
	steerSleigh,
	stepSleigh,
	throwLoad,
} from "./sleigh-engine";
import type { SleighMoves } from "./sleigh-replay";
import { HAZARDS, SLEIGH } from "./sleigh-rules";
import type { SleighGame, SleighLoad } from "./sleigh-state";

export interface SleighMove {
	/** Where to steer, in centimetres; null keeps the course. */
	steer: { x: number; y: number } | null;
	toss: SleighLoad | null;
}

const CRUISE = 3.2;
/** Ticks between two looks at the route. */
const LOOK_EVERY = 3;
/** Seconds ahead in which a danger and a treat matter. */
const DANGER_S = 0.55;
const TREAT_S = 0.45;
/** Too late to change sides. */
const NEAR_S = 0.32;

const seconds = (game: SleighGame, z: number) => (z - game.z) / game.speed;

/** The next chimney that still wants something. */
function nextChimney(game: SleighGame): SleighItem | undefined {
	const lands = landingZ(game);
	return game.items.find(
		({ kind, z }, index) =>
			index >= game.next &&
			!game.spent[index] &&
			(kind === "chimney" || kind === "naughty") &&
			z > lands - 3
	);
}

/** Round a water tower: on the side of the next chimney, or the side it is on
 * already once the tower is near. */
function round(game: SleighGame, x: number, item: SleighItem): number {
	const { radius } = HAZARDS.tower;
	const from = seconds(game, item.z) < NEAR_S ? game.x : x;
	const side = Math.sign(from - item.x || 1);
	const there = item.x + side * (radius + 0.9);
	return Math.abs(there) > SLEIGH.reach.side
		? item.x - side * (radius + 0.9)
		: there;
}

interface Course {
	x: number;
	y: number;
}

/** Whether the sleigh is, or will be, in the way of something this wide. */
const inTheWay = (
	game: SleighGame,
	item: SleighItem,
	{ x }: Course,
	radius: number
) =>
	seconds(game, item.z) < DANGER_S &&
	Math.min(Math.abs(x - item.x), Math.abs(game.x - item.x)) < radius + 0.5;

/** The course past one item of the route. */
function past(game: SleighGame, item: SleighItem, course: Course): Course {
	const left = seconds(game, item.z);
	switch (item.kind) {
		case "stack":
			return inTheWay(game, item, course, HAZARDS.stack.radius)
				? { x: course.x, y: 6 }
				: course;
		case "tower":
			return inTheWay(game, item, course, HAZARDS.tower.radius)
				? { x: round(game, course.x, item), y: course.y }
				: course;
		case "boost":
		case "sack":
		case "shield":
		case "star":
			return left > 0.05 && left < TREAT_S ? { x: item.x, y: item.y } : course;
		case "gift":
			return game.phase === "dash" && left > 0.05 && left < TREAT_S
				? { x: item.x, y: item.y }
				: course;
		default:
			return course;
	}
}

/** Out of the way of rockets and thieves. */
function dodge(game: SleighGame, course: Course): Course {
	let { x, y } = course;
	for (const rocket of game.rockets) {
		const soon = rocket.lands - game.tick < 30;
		if (soon && Math.abs(rocket.x - x) < 2 && Math.abs(rocket.y - y) < 2) {
			y = rocket.y > 4 ? 2 : 6.5;
		}
	}
	for (const thief of game.thieves) {
		const { z } = game.items[thief.item] as SleighItem;
		if (seconds(game, z) < 0.5 && Math.abs(thief.x - game.x) < 2.2) {
			y = thief.y > 4 ? 1.8 : 6.6;
			({ x } = course);
		}
	}
	return { x, y };
}

function plan(game: SleighGame): Course {
	let course: Course = { x: nextChimney(game)?.x ?? 0, y: CRUISE };
	for (let index = game.next; index < game.items.length; index += 1) {
		const item = game.items[index] as SleighItem;
		if (seconds(game, item.z) > DANGER_S) {
			break;
		}
		if (!game.spent[index]) {
			course = past(game, item, course);
		}
	}
	return dodge(game, course);
}

/** What the computer does this tick. */
export function pilotMove(game: SleighGame): SleighMove {
	const move: SleighMove = { steer: null, toss: null };
	if (game.tick % LOOK_EVERY === 0) {
		const { x, y } = plan(game);
		move.steer = { x: Math.round(x * 100), y: Math.round(y * 100) };
	}
	const lands = landingZ(game);
	const aim = aimAt(game, game.x, lands);
	const item = aim && (game.items[aim.item] as SleighItem);
	if (item && item.z - lands < (game.speed / SLEIGH.rate) * 2) {
		move.toss = item.kind === "naughty" ? "coal" : "present";
	}
	return move;
}

/** Flies a whole run, or its first `ticks` ticks, and writes down the moves. */
export function flyRun(
	seed: number,
	ticks = Number.POSITIVE_INFINITY
): { game: SleighGame; moves: SleighMoves } {
	const game = newSleighGame(seed);
	const steers: number[] = [];
	const throws: number[] = [];
	while (game.phase !== "over" && game.tick < ticks) {
		const { steer, toss } = pilotMove(game);
		if (steer) {
			steerSleigh(game, steer.x / 100, steer.y / 100);
			steers.push(game.tick, steer.x, steer.y);
		}
		const { tick } = game;
		if (toss && throwLoad(game, toss)) {
			throws.push(tick, toss === "coal" ? 1 : 0);
		}
		stepSleigh(game);
	}
	return { game, moves: { steers, throws, ticks: game.tick } };
}

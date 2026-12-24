/**
 * Farm defence: the state of a run, the waves of a seed and the moves of the
 * player. ./farm-defence-engine plays the ticks. Whole numbers only and no
 * chance but the seeded wave list, so the browser and the server always get the
 * same fight. Zod free.
 */
import { hash32, rng } from "./climb-rng";
import {
	cropHealth,
	DEFENCE,
	DEFENCE_CROPS,
	DEFENCE_ROBOT_IDS,
	DEFENCE_ROBOTS,
	type DefenceCropId,
	type DefenceRobotId,
	type DefenceTwist,
	digScrap,
	waveBudget,
} from "./farm-defence-rules";

/** What the player did, and the tick it was done before. */
export type DefenceOrder =
	| {
			act: "plant";
			crop: DefenceCropId;
			lane: number;
			tick: number;
			tile: number;
	  }
	| { act: "dig"; lane: number; tick: number; tile: number }
	/** Start the next wave without waiting for the break to end. */
	| { act: "ready"; tick: number };

type Untimed<T> = T extends { tick: number } ? Omit<T, "tick"> : never;
export type DefenceMove = Untimed<DefenceOrder>;

export interface FieldCrop {
	hp: number;
	id: number;
	kind: DefenceCropId;
	lane: number;
	level: number;
	maxHp: number;
	tile: number;
	/** Ticks until it can act again. */
	wait: number;
}

export interface FieldRobot {
	hp: number;
	id: number;
	kind: DefenceRobotId;
	lane: number;
	maxHp: number;
	/** Ticks it stays soaked. */
	soaked: number;
	wait: number;
	x: number;
}

/** Something to show for this tick; the rules never read it. */
export interface FieldEffect {
	/** Where a shot came from, null when nothing was fired. */
	from: number | null;
	id: number;
	kind: "barn" | "blast" | "break" | "rocket" | "sap" | "shot" | "soak";
	lane: number;
	x: number;
}

export interface ComingRobot {
	at: number;
	kind: DefenceRobotId;
	lane: number;
}

export interface DefenceGame {
	barn: number;
	/** Ticks left of the break before the next wave. */
	breakLeft: number;
	/** Robots of this wave that have not walked in yet. */
	coming: ComingRobot[];
	crops: FieldCrop[];
	destroyed: number;
	effects: FieldEffect[];
	/** Waves held so far. */
	held: number;
	nextId: number;
	phase: "break" | "over" | "wave";
	robots: FieldRobot[];
	scrap: number;
	seed: number;
	tick: number;
	twist: DefenceTwist;
	/** The wave being fought, or the next one during a break. */
	wave: number;
	waveTick: number;
}

/** A crop's middle, in units from the barn. */
export const cropX = (tile: number): number =>
	tile * DEFENCE.tile + DEFENCE.tile / 2;

export const newDefence = (seed: number, twist: DefenceTwist): DefenceGame => ({
	barn: DEFENCE.barn,
	breakLeft: DEFENCE.breakTicks,
	coming: [],
	crops: [],
	destroyed: 0,
	effects: [],
	held: 0,
	nextId: 1,
	phase: "break",
	robots: [],
	scrap: twist.start,
	seed,
	tick: 0,
	twist,
	wave: 1,
	waveTick: 0,
});

/* ---------------------------------- waves --------------------------------- */

/** The robots of a wave: drawn from the seed and the wave alone. */
export function waveRobots(seed: number, wave: number): ComingRobot[] {
	const random = rng(hash32(`${seed}:${wave}`));
	const pick = (count: number) => Math.floor(random() * count);
	const kinds = DEFENCE_ROBOT_IDS.filter(
		(id) => DEFENCE_ROBOTS[id].fromWave <= wave
	);
	const out: ComingRobot[] = [];
	let left = waveBudget(wave);
	let at = 0;
	for (;;) {
		const open = kinds.filter((id) => DEFENCE_ROBOTS[id].cost <= left);
		const kind = open[pick(open.length)];
		if (!kind) {
			return out;
		}
		out.push({ at, kind, lane: pick(DEFENCE.lanes) });
		left -= DEFENCE_ROBOTS[kind].cost;
		at += Math.max(5, 26 - wave) + pick(10);
	}
}

/* --------------------------------- orders --------------------------------- */

const cropAt = (game: DefenceGame, lane: number, tile: number) =>
	game.crops.find((crop) => crop.lane === lane && crop.tile === tile);

const onField = (lane: number, tile: number): boolean =>
	Number.isInteger(lane) &&
	Number.isInteger(tile) &&
	lane >= 0 &&
	lane < DEFENCE.lanes &&
	tile >= 0 &&
	tile < DEFENCE.tiles;

/** Why a move is not possible now, or null when it is. */
export function moveRefusal(
	game: DefenceGame,
	move: DefenceMove
): "banned" | "best" | "busy" | "empty" | "field" | "over" | "poor" | null {
	if (game.phase === "over") {
		return "over";
	}
	if (move.act === "ready") {
		return game.phase === "break" ? null : "busy";
	}
	if (!onField(move.lane, move.tile)) {
		return "field";
	}
	const there = cropAt(game, move.lane, move.tile);
	if (move.act === "dig") {
		return there ? null : "empty";
	}
	if (game.twist.ban === move.crop) {
		return "banned";
	}
	if (there && there.kind !== move.crop) {
		return "busy";
	}
	if (there && there.level >= DEFENCE.maxLevel) {
		return "best";
	}
	return game.scrap < DEFENCE_CROPS[move.crop].price ? "poor" : null;
}

/** Does a move; false, with nothing changed, when it is not possible. */
export function doMove(game: DefenceGame, move: DefenceMove): boolean {
	if (moveRefusal(game, move)) {
		return false;
	}
	if (move.act === "ready") {
		game.breakLeft = 0;
		return true;
	}
	const there = cropAt(game, move.lane, move.tile);
	if (move.act === "dig") {
		if (there) {
			game.scrap += digScrap(there.kind, there.level);
			game.crops = game.crops.filter((crop) => crop !== there);
		}
		return true;
	}
	game.scrap -= DEFENCE_CROPS[move.crop].price;
	if (there) {
		there.level += 1;
		there.maxHp = cropHealth(there.kind, there.level);
		there.hp = there.maxHp;
		return true;
	}
	const hp = cropHealth(move.crop, 1);
	game.crops.push({
		hp,
		id: game.nextId,
		kind: move.crop,
		lane: move.lane,
		level: 1,
		maxHp: hp,
		tile: move.tile,
		wait: 0,
	});
	game.nextId += 1;
	return true;
}

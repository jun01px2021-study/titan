/**
 * Smissmas Sleigh Run: what a run is made of, from its first tick to
 * its last. The rules that change it are ./sleigh-engine. Zod free.
 */
import type { SleighItem, SleighItemKind } from "./sleigh-course";

export type SleighLoad = "coal" | "present";
export type SleighGrade = "hit" | "miss" | "perfect" | "wrong";
export type SleighPhase = "dash" | "over" | "route";
export type SleighHurt = "rocket" | "stack" | "thief" | "tower";

/** Something thrown that is still in the air. */
export interface SleighDrop {
	from: { x: number; y: number; z: number };
	grade: SleighGrade;
	id: number;
	/** The chimney it goes into, by its place on the route; -1 for none. */
	item: number;
	lands: number;
	load: SleighLoad;
	thrown: number;
	x: number;
	z: number;
}

/** A sentry's rocket on its way to where the sleigh was. */
export interface SleighRocket {
	fired: number;
	from: { x: number; z: number };
	id: number;
	lands: number;
	x: number;
	y: number;
}

/** A robot that has seen the sleigh and drifts over to it. */
export interface SleighThief {
	item: number;
	x: number;
	y: number;
}

export type SleighEvent =
	| { kind: "drop"; load: SleighLoad }
	| { kind: "empty" }
	| {
			grade: SleighGrade;
			item: number;
			kind: "land";
			load: SleighLoad;
			points: number;
			x: number;
			z: number;
	  }
	| { item: number; kind: "pickup"; what: SleighItemKind }
	| { by: SleighHurt; item: number; kind: "hurt" }
	| { by: SleighHurt; item: number; kind: "shield" }
	| { id: number; kind: "fire"; item: number }
	| { id: number; kind: "burst"; x: number; y: number }
	| { item: number; kind: "steal"; lost: number }
	| { item: number; kind: "ram"; points: number }
	| { kind: "combo"; times: number }
	| { kind: "dash" }
	| { kind: "tree"; hearts: number; points: number; presents: number }
	| { kind: "lost" };

export interface SleighGame {
	/** Ticks a boost and a star still last. */
	boost: number;
	/** Coal and presents that went where they belong. */
	delivered: number;
	drops: SleighDrop[];
	events: SleighEvent[];
	/** It got to the tree. */
	finished: boolean;
	hearts: number;
	items: readonly SleighItem[];
	/** The highest combo of the run. */
	mostCombo: number;
	/** The first item that is not behind the sleigh yet. */
	next: number;
	perfect: number;
	phase: SleighPhase;
	presents: number;
	rockets: SleighRocket[];
	/** Ticks that nothing hurts. */
	safe: number;
	score: number;
	seed: number;
	shield: boolean;
	speed: number;
	/** Items that are done with: served, caught, hit or fired. */
	spent: Uint8Array;
	star: number;
	/** Deliveries in a row. */
	streak: number;
	/** Where the player steers to. */
	target: { x: number; y: number };
	thieves: SleighThief[];
	/** The tick of the last throw. */
	threw: number;
	thrown: number;
	tick: number;
	vx: number;
	vy: number;
	x: number;
	y: number;
	z: number;
}

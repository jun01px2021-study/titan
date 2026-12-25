/**
 * Smissmas Sleigh Run: the route a seed makes. A beat about once a second:
 * a chimney to serve, and between two chimneys something to dodge or to catch.
 * The same seed is the same route on every device. Zod free.
 */
import { rng } from "./climb-rng";
import { HAZARDS, SLEIGH, speedAt } from "./sleigh-rules";

export type SleighItemKind =
	| "boost"
	| "chimney"
	| "gift"
	| "naughty"
	| "sack"
	| "shield"
	| "stack"
	| "star"
	| "thief"
	| "tower"
	| "turret";

export interface SleighItem {
	kind: SleighItemKind;
	x: number;
	y: number;
	z: number;
}

const SIDE = SLEIGH.reach.side;
/** Seconds between two beats at the start and at the end of the route. */
const BEAT_S = { first: 1.25, last: 0.98 } as const;
/** The first chimney, and where the first danger may come. */
const FIRST_Z = 62;
const CALM_Z = 230;
/** Chimneys keep this far from the sides, so the sleigh can line up. */
const EDGE = 1.6;
/** Beats between two sacks, two treats (boost, shield, star). */
const SACK_EVERY = 6;
const TREAT_EVERY = 9;
/** Two chimneys in a row on one roof stand this many seconds apart. */
const TWIN_S = 0.42;

const HAZARD_BAG = ["stack", "tower", "thief", "turret"] as const;
type HazardKind = (typeof HAZARD_BAG)[number];
/** From which share of the route a danger may come. */
const HAZARD_FROM: Readonly<Record<HazardKind, number>> = {
	stack: 0,
	thief: 0.14,
	tower: 0.05,
	turret: 0.24,
};
const TREATS = ["boost", "star", "shield"] as const;

type Random = () => number;

const clamp = (value: number, most: number) =>
	Math.max(-most, Math.min(most, value));
const between = (random: Random, least: number, most: number) =>
	least + random() * (most - least);
/** Whole centimetres, so a route reads the same wherever it is written. */
const tidy = (value: number) => Math.round(value * 100) / 100;

/** The next danger: one the route is ready for, and not the last one again. */
function nextHazard(
	random: Random,
	share: number,
	last: HazardKind | null
): HazardKind {
	const ready = HAZARD_BAG.filter(
		(kind) => HAZARD_FROM[kind] <= share && kind !== last
	);
	return ready[Math.floor(random() * ready.length)] ?? "stack";
}

/** Where a danger stands: in the way from one chimney to the next, but never
 * so near a chimney that serving it means a crash. */
function hazardX(random: Random, from: number, to: number, kind: HazardKind) {
	const middle = (from + to) / 2 + between(random, -1.2, 1.2);
	if (kind === "turret") {
		return clamp(middle + (random() < 0.5 ? -5 : 5), SIDE);
	}
	if (kind !== "tower" && kind !== "stack") {
		return clamp(middle, SIDE - 1);
	}
	const least = HAZARDS[kind].radius + 1.7;
	const away = middle - to;
	const side = away === 0 ? 1 : Math.sign(away);
	const x = Math.abs(away) < least ? to + side * least : middle;
	// At the edge of the street it goes to the chimney's other side.
	return Math.abs(x) > SIDE ? to - side * least : x;
}

/** A row of small presents that leads towards the next chimney. */
function giftRow(
	random: Random,
	from: { x: number; z: number },
	to: { x: number; z: number }
): SleighItem[] {
	const high = between(random, 2.2, 5.2);
	return [0.25, 0.42, 0.59, 0.76].map((k, index) => ({
		kind: "gift",
		x: tidy(from.x + (to.x - from.x) * k),
		y: tidy(high + (index === 1 || index === 2 ? 0.6 : 0)),
		z: tidy(from.z + (to.z - from.z) * k),
	}));
}

/** The presents on the last dash: a winding line to the tree. */
function dashRow(random: Random): SleighItem[] {
	const turn = random() < 0.5 ? -1 : 1;
	const line = [0, 2.6, 4.6, 5.4, 4.6, 2.6, 0, -2.6, -4.6, -5.4, -4.6, -2.6, 0];
	return line.map((x, index) => ({
		kind: "gift",
		x: tidy(x * turn),
		y: tidy(2.4 + (index % 6) * 0.45),
		z: SLEIGH.routeLength + 26 + index * 12.5,
	}));
}

interface Beat {
	naughty: boolean;
	twin: boolean;
	x: number;
	z: number;
}

/** The chimneys of the route, a beat apart and within reach of each other. */
function makeBeats(random: Random): Beat[] {
	const beats: Beat[] = [];
	let x = 0;
	let z = FIRST_Z;
	let sinceTwin = 0;
	while (z < SLEIGH.routeLength - 30) {
		const share = z / SLEIGH.routeLength;
		const seconds = BEAT_S.first + (BEAT_S.last - BEAT_S.first) * share;
		const twin = share > 0.1 && sinceTwin > 4 && random() < 0.3;
		sinceTwin = twin ? 0 : sinceTwin + 1;
		beats.push({
			naughty: share > 0.09 && random() < 0.16 + share * 0.14,
			twin,
			x: tidy(x),
			z: tidy(z),
		});
		const step = between(random, 1.6, 4.4 + share * 3.4);
		const away = random() < 0.5 ? -step : step;
		// Off the street means back the other way.
		x = Math.abs(x + away) > SIDE - EDGE ? x - away : x + away;
		x = clamp(x, SIDE - EDGE);
		z += speedAt(z) * (seconds + (twin ? TWIN_S : 0));
	}
	return beats;
}

/** What the route has had lately, so nothing comes too often. */
interface Mix {
	last: HazardKind | null;
	sinceTreat: number;
	treat: number;
}

/** What lies between a chimney and the next one: something to catch, or
 * something to fly round. */
function fillGap(
	random: Random,
	mix: Mix,
	index: number,
	from: { x: number; z: number },
	to: Beat
): SleighItem[] {
	const share = from.z / SLEIGH.routeLength;
	const z = tidy((from.z + to.z) / 2);
	const beside = (by: number) =>
		tidy(clamp((from.x + to.x) / 2 + between(random, -by, by), SIDE - 1));
	mix.sinceTreat += 1;
	if (index % SACK_EVERY === SACK_EVERY - 2) {
		const x = beside(2);
		return [{ kind: "sack", x, y: tidy(between(random, 2.4, 4.8)), z }];
	}
	if (mix.sinceTreat >= TREAT_EVERY) {
		const kind = TREATS[mix.treat % TREATS.length] ?? "star";
		mix.sinceTreat = 0;
		mix.treat += 1;
		const x = beside(3);
		return [{ kind, x, y: tidy(between(random, 2.6, 5.4)), z }];
	}
	if (from.z > CALM_Z && random() < 0.42 + share * 0.38) {
		const kind = nextHazard(random, share, mix.last);
		mix.last = kind;
		const x = tidy(hazardX(random, from.x, to.x, kind));
		const y = kind === "thief" ? tidy(between(random, 2.4, 5)) : 0;
		return [{ kind, x, y, z }];
	}
	return random() < 0.5 ? giftRow(random, from, to) : [];
}

/** The route of a seed, nearest first. */
export function makeSleighCourse(seed: number): SleighItem[] {
	const random = rng(seed);
	const beats = makeBeats(random);
	const items: SleighItem[] = [];
	const mix: Mix = {
		last: null,
		sinceTreat: 0,
		treat: Math.floor(random() * TREATS.length),
	};
	for (const [index, { naughty, twin, x, z }] of beats.entries()) {
		items.push({ kind: naughty ? "naughty" : "chimney", x, y: 0, z });
		const start = twin ? z + speedAt(z) * TWIN_S : z;
		if (twin) {
			const bad = naughty && random() < 0.5;
			items.push({
				kind: bad ? "naughty" : "chimney",
				x,
				y: 0,
				z: tidy(start),
			});
		}
		const next = beats[index + 1];
		if (next) {
			items.push(...fillGap(random, mix, index, { x, z: start }, next));
		}
	}
	items.push(...dashRow(random));
	return items.sort((a, b) => a.z - b.z);
}

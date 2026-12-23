// How strong and how rich a rolled wave is (#1660). The numbers follow Valve's
// own missions of each difficulty: every wave is a bit stronger than the one
// before it, and pays a bit more.

import type { Dice } from "@/lib/randomize/dice";

import type { KvNode } from "../keyvalues";
import type { Skill, WaveSpawn } from "../mission";
import { numberOf } from "../numbers";
import type { Level } from "../presets/ready";
import { facesOf } from "../squad";

/** From the first wave of a mission to its last. */
type Range = readonly [first: number, last: number];

interface Balance {
	/** What a wave pays. */
	credits: Range;
	/** What the small robots of a wave weigh together: a Soldier is 1. */
	crowd: Range;
	/** What the giants of a wave weigh together: a Giant Soldier is 1. */
	giants: Range;
	/** How hard its robots are, 0 to 1. */
	hard: Range;
	respawn: number;
	/** The money to start with. */
	start: readonly number[];
	tankHealth: Range;
}

export const BALANCE: Readonly<Record<Level, Balance>> = {
	advanced: {
		credits: [700, 1400],
		crowd: [46, 92],
		giants: [1.5, 9],
		hard: [0.35, 0.8],
		respawn: 7,
		start: [600, 800, 1000],
		tankHealth: [20_000, 34_000],
	},
	expert: {
		credits: [800, 1500],
		crowd: [54, 108],
		giants: [2.5, 13],
		hard: [0.5, 1],
		respawn: 7,
		start: [600, 800, 1000],
		tankHealth: [23_000, 40_000],
	},
	intermediate: {
		credits: [600, 1100],
		crowd: [38, 72],
		giants: [1, 5],
		hard: [0.15, 0.55],
		respawn: 6,
		start: [400, 600, 800],
		tankHealth: [17_000, 27_000],
	},
	normal: {
		credits: [500, 900],
		crowd: [30, 56],
		giants: [0.8, 3],
		hard: [0, 0.3],
		respawn: 5,
		start: [400, 500, 600],
		tankHealth: [14_000, 22_000],
	},
};

/** A number of the range, `at` 0 for the first wave and 1 for the last. */
export const along = ([first, last]: Range, at: number): number =>
	first + (last - first) * at;

/** About as much, up to `share` more or less. */
export const about = (dice: Dice, value: number, share: number): number =>
	value * (1 + (dice.next() * 2 - 1) * share);

export const toStep = (value: number, step: number): number =>
	Math.round(value / step) * step;

/** How well the robots without a template aim, by how hard the wave is. */
export function skillAt(hard: number): Skill {
	if (hard < 0.1) {
		return "Easy";
	}
	if (hard < 0.45) {
		return "Normal";
	}
	return hard < 0.7 ? "Hard" : "Expert";
}

const PAY_STEP = 50;
/** Small enough that a wave never pays less than the one before it. */
const PAY_SWING = 0.05;

/** What each wave pays, more every time. */
export function wavePay(dice: Dice, level: Level, waves: number): number[] {
	const pays: number[] = [];
	for (let wave = 0; wave < waves; wave += 1) {
		const pay = along(BALANCE[level].credits, placeOf(wave, waves));
		pays.push(
			Math.max(pays.at(-1) ?? 0, toStep(about(dice, pay, PAY_SWING), PAY_STEP))
		);
	}
	return pays;
}

/** A wave on its own is from the first half of a mission. */
const ALONE = 0.35;

/** Where a wave stands in its mission, from 0 to 1. */
export const placeOf = (wave: number, waves: number): number =>
	waves > 1 ? wave / (waves - 1) : ALONE;

const GIANT_WEIGHT = 8;
const TANK_WEIGHT = 30;
/** A giant with more health than usual, a boss, weighs one for this much. */
const HEALTH_WEIGHT = 1000;

/** What a squad weighs in its wave, to share out the money. */
export function weightOf(
	{ spawner, totalCount }: Pick<WaveSpawn, "spawner" | "totalCount">,
	templates: readonly KvNode[]
): number {
	const faces = facesOf(spawner, templates);
	const health = spawner?.kind === "bot" ? numberOf(spawner.health) : null;
	const giantWeight = Math.max(GIANT_WEIGHT, (health ?? 0) / HEALTH_WEIGHT);
	const each = faces.map(({ giant, look }) => {
		if (look === "tank") {
			return TANK_WEIGHT;
		}
		return giant ? giantWeight : 1;
	});
	const sum = each.reduce((total, weight) => total + weight, 0);
	return ((numberOf(totalCount) ?? 1) * sum) / Math.max(1, faces.length);
}

/** What the squads pay together. */
export const payOf = (spawns: readonly WaveSpawn[]): number =>
	spawns.reduce(
		(sum, { totalCurrency }) => sum + (numberOf(totalCurrency) ?? 0),
		0
	);

const SHARE_STEP = 5;

/** The money over the squads, by what they weigh; none of it gets lost. */
export function sharePay(
	spawns: readonly WaveSpawn[],
	pay: number,
	templates: readonly KvNode[]
): WaveSpawn[] {
	const weights = spawns.map((spawn) => weightOf(spawn, templates));
	const all = weights.reduce((sum, weight) => sum + weight, 0);
	let left = pay;
	return spawns.map((spawn, i) => {
		const fair = all > 0 ? (pay * (weights[i] ?? 0)) / all : 0;
		const share =
			i === spawns.length - 1 ? left : Math.min(left, toStep(fair, SHARE_STEP));
		left -= share;
		return { ...spawn, totalCurrency: String(share) };
	});
}

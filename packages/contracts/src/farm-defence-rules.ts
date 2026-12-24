/**
 * Farm defence: the crops that fight, the robots that walk, the daily twists
 * and the limits of a run. Whole numbers only, so the browser and the server
 * work out the same fight (./farm-defence-engine plays it). Zod free.
 *
 * The field is 5 lanes of 8 tiles. A tile is 1,000 units wide; the barn stands
 * at 0 and robots walk towards it from the right. A tick is a tenth of a second.
 */
import { hash32 } from "./climb-rng";

export const DEFENCE = {
	/** Hits the barn takes before it falls. */
	barn: 5,
	/** Ticks between two waves; the player may start the next one sooner. */
	breakTicks: 100,
	lanes: 5,
	/** Levels a crop can reach. */
	maxLevel: 3,
	/** A run ends as a win after this many waves. */
	maxWaves: 40,
	/** Percent of a hit's damage a soaked robot takes. */
	soakDamage: 135,
	/** Percent of its speed a soaked robot keeps. */
	soakSpeed: 60,
	/** Where robots enter, just outside the last tile. */
	spawnX: 8400,
	startScrap: 500,
	ticksPerSecond: 10,
	tile: 1000,
	tiles: 8,
	/** Percent of its speed a robot keeps in a Sapper Vine. */
	vineSpeed: 25,
} as const;

/** What a run may send and how long it may take. */
export const DEFENCE_LIMITS = {
	/** A daily challenge can still be started this long after its UTC day. */
	dailyGraceMs: 5 * 60_000,
	/** How far the fight may run past the wall time since the start: the start
	 * request travels while the fight begins. */
	lateStartMs: 3000,
	maxOrders: 1500,
	/** The longest fight: 40 minutes. */
	maxTicks: 24_000,
	runTtlMs: 2 * 60 * 60_000,
} as const;

/* ---------------------------------- crops --------------------------------- */

export const DEFENCE_CROP_IDS = [
	"squash",
	"cabbage",
	"peppers",
	"pumpkin",
	"vine",
] as const;
export type DefenceCropId = (typeof DEFENCE_CROP_IDS)[number];

export interface DefenceCrop {
	/** Units around the robot it hits that are hit too (0: only that robot). */
	blast: number;
	blurb: string;
	/** Damage of one shot at level 1. */
	damage: number;
	/** Ticks between two shots. */
	every: number;
	health: number;
	id: DefenceCropId;
	name: string;
	/** Scrap for planting it, and for each level after that. */
	price: number;
	/** How far it shoots, in tiles; 0 for a crop that does not shoot. */
	range: number;
	/** Ticks a hit robot stays soaked at level 1. */
	soak: number;
}

export const DEFENCE_CROPS: Readonly<Record<DefenceCropId, DefenceCrop>> = {
	cabbage: {
		blast: 900,
		blurb: "Throws Jarate. Soaked robots walk slower and take 35% more damage.",
		damage: 6,
		every: 40,
		health: 150,
		id: "cabbage",
		name: "Jarate Cabbage",
		price: 75,
		range: 4,
		soak: 45,
	},
	peppers: {
		blast: 900,
		blurb: "Fires a rocket that also hits the robots around its target.",
		damage: 44,
		every: 24,
		health: 150,
		id: "peppers",
		name: "Rocket Peppers",
		price: 200,
		range: 5,
		soak: 0,
	},
	pumpkin: {
		blast: 1500,
		blurb: "Blocks the lane and blows up when the robots break it.",
		damage: 120,
		every: 0,
		health: 900,
		id: "pumpkin",
		name: "Payload Pumpkin",
		price: 50,
		range: 0,
		soak: 0,
	},
	squash: {
		blast: 0,
		blurb: "A sentry gun on a stalk. Shoots the first robot in its lane.",
		damage: 13,
		every: 8,
		health: 150,
		id: "squash",
		name: "Sentry Squash",
		price: 100,
		range: 8,
		soak: 0,
	},
	vine: {
		blast: 500,
		blurb: "Saps the robots that step on it and holds them until it is spent.",
		damage: 14,
		every: 5,
		health: 420,
		id: "vine",
		name: "Sapper Vine",
		price: 50,
		range: 0,
		soak: 0,
	},
};

/** Percent of the level 1 damage and health at levels 1 to 3. */
const LEVEL_DAMAGE = [100, 170, 260] as const;
const LEVEL_HEALTH = [100, 150, 220] as const;

const atLevel = (value: number, table: readonly number[], level: number) =>
	Math.floor((value * (table[level - 1] ?? 100)) / 100);

export const cropDamage = (id: DefenceCropId, level: number): number =>
	atLevel(DEFENCE_CROPS[id].damage, LEVEL_DAMAGE, level);

export const cropHealth = (id: DefenceCropId, level: number): number =>
	atLevel(DEFENCE_CROPS[id].health, LEVEL_HEALTH, level);

/** Scrap back for digging up a crop: half of what went into it. */
export const digScrap = (id: DefenceCropId, level: number): number =>
	Math.floor((DEFENCE_CROPS[id].price * level) / 2);

/* --------------------------------- robots --------------------------------- */

export const DEFENCE_ROBOT_IDS = [
	"scout",
	"soldier",
	"pyro",
	"demoman",
	"sniper",
	"medic",
	"heavy",
	"giant",
] as const;
export type DefenceRobotId = (typeof DEFENCE_ROBOT_IDS)[number];

export interface DefenceRobot {
	/** Hits the barn takes when it gets there. */
	barn: number;
	/** What it takes from a wave's budget. */
	cost: number;
	damage: number;
	/** Ticks between two hits on a crop. */
	every: number;
	/** The first wave it can walk in. */
	fromWave: number;
	/** Health it gives the robots around it, every `every` ticks. */
	heal: number;
	health: number;
	name: string;
	/** Units from a crop's middle at which it stops and hits it. */
	reach: number;
	/** Scrap for destroying it. */
	scrap: number;
	/** Units a tick. */
	speed: number;
}

export const DEFENCE_ROBOTS: Readonly<Record<DefenceRobotId, DefenceRobot>> = {
	demoman: {
		barn: 1,
		cost: 4,
		damage: 90,
		every: 30,
		fromWave: 5,
		heal: 0,
		health: 160,
		name: "Demoman robot",
		reach: 1600,
		scrap: 14,
		speed: 34,
	},
	giant: {
		barn: 3,
		cost: 18,
		damage: 24,
		every: 3,
		fromWave: 8,
		heal: 0,
		health: 1500,
		name: "Giant Heavy robot",
		reach: 1200,
		scrap: 60,
		speed: 17,
	},
	heavy: {
		barn: 1,
		cost: 7,
		damage: 11,
		every: 2,
		fromWave: 6,
		heal: 0,
		health: 420,
		name: "Heavy robot",
		reach: 1200,
		scrap: 24,
		speed: 25,
	},
	medic: {
		barn: 1,
		cost: 4,
		damage: 4,
		every: 6,
		fromWave: 7,
		heal: 8,
		health: 150,
		name: "Medic robot",
		reach: 700,
		scrap: 14,
		speed: 34,
	},
	pyro: {
		barn: 1,
		cost: 4,
		damage: 9,
		every: 3,
		fromWave: 3,
		heal: 0,
		health: 190,
		name: "Pyro robot",
		reach: 700,
		scrap: 14,
		speed: 40,
	},
	scout: {
		barn: 1,
		cost: 2,
		damage: 10,
		every: 8,
		fromWave: 1,
		heal: 0,
		health: 65,
		name: "Scout robot",
		reach: 600,
		scrap: 8,
		speed: 62,
	},
	sniper: {
		barn: 1,
		cost: 4,
		damage: 60,
		every: 35,
		fromWave: 9,
		heal: 0,
		health: 110,
		name: "Sniper robot",
		reach: 3500,
		scrap: 14,
		speed: 32,
	},
	soldier: {
		barn: 1,
		cost: 3,
		damage: 36,
		every: 16,
		fromWave: 2,
		heal: 0,
		health: 140,
		name: "Soldier robot",
		reach: 1800,
		scrap: 11,
		speed: 34,
	},
};

/** What a wave may spend on robots. */
export const waveBudget = (wave: number): number =>
	8 + 4 * wave + Math.floor((wave * wave) / 4);

/** Percent of their health the robots of a wave have: a tenth more each wave. */
export function waveHealth(wave: number): number {
	let percent = 100;
	for (let i = 1; i < wave; i += 1) {
		percent += Math.floor(percent / 10);
	}
	return percent;
}

/** Scrap for holding a wave. */
export const waveScrap = (wave: number): number => 100 + 10 * wave;

/* ---------------------------------- daily --------------------------------- */

export interface DefenceTwist {
	/** A crop that is not for sale today. */
	ban: DefenceCropId | null;
	/** Percent of the robots' usual health. */
	health: number;
	id: string;
	name: string;
	/** Percent of the usual scrap for a destroyed robot. */
	scrap: number;
	/** Percent of the robots' usual speed. */
	speed: number;
	/** Scrap at the start. */
	start: number;
	text: string;
}

const PLAIN: DefenceTwist = {
	ban: null,
	health: 100,
	id: "plain",
	name: "Free run",
	scrap: 100,
	speed: 100,
	start: DEFENCE.startScrap,
	text: "New waves every time.",
};

export const DEFENCE_TWISTS: readonly [DefenceTwist, ...DefenceTwist[]] = [
	{
		...PLAIN,
		health: 80,
		id: "rush",
		name: "Rush hour",
		speed: 130,
		text: "Robots walk 30% faster and have 20% less health.",
	},
	{
		...PLAIN,
		health: 125,
		id: "plating",
		name: "Thick plating",
		scrap: 125,
		text: "Robots have 25% more health and leave 25% more scrap.",
	},
	{
		...PLAIN,
		ban: "pumpkin",
		id: "no-pumpkins",
		name: "Pumpkins sold out",
		start: 600,
		text: "No Payload Pumpkins today. You start with 600 scrap.",
	},
	{
		...PLAIN,
		id: "stockpile",
		name: "Full scrap heap",
		scrap: 70,
		start: 1000,
		text: "You start with 1,000 scrap. Robots leave 30% less.",
	},
	{
		...PLAIN,
		ban: "peppers",
		health: 90,
		id: "no-rockets",
		name: "Rockets recalled",
		start: 550,
		text: "No Rocket Peppers today. You start with 550 scrap, and robots have 10% less health.",
	},
];

const DAY_MS = 86_400_000;
/** Challenge 1 is 24 December 2026 (UTC). */
const FIRST_DAY = Date.UTC(2026, 11, 24);

/** The number of the daily challenge at `now`. */
export const defenceDay = (now: Date): number =>
	Math.max(1, Math.floor((now.getTime() - FIRST_DAY) / DAY_MS) + 1);

/** When the challenge after the one at `now` begins. */
export const defenceDayEndsAt = (now: Date): Date =>
	new Date((Math.floor(now.getTime() / DAY_MS) + 1) * DAY_MS);

/**
 * The challenge a run may start on at `now`: today's, or yesterday's in the
 * first minutes after UTC midnight. Null for any other day.
 */
export function acceptDefenceDay(day: number, now: Date): number | null {
	const before = new Date(now.getTime() - DEFENCE_LIMITS.dailyGraceMs);
	return day === defenceDay(now) || day === defenceDay(before) ? day : null;
}

/** The waves of a day's challenge, the same for everyone. */
export const defenceDaySeed = (day: number): number =>
	hash32(`titan-farm-defence:${day}`);

/** The day's twist; a free run (`null`) has none. */
export const defenceTwist = (day: number | null): DefenceTwist =>
	day === null
		? PLAIN
		: (DEFENCE_TWISTS[(day - 1) % DEFENCE_TWISTS.length] ?? DEFENCE_TWISTS[0]);

export interface DefenceGoal {
	/** Credits (cents), before the weekly limit of the arcade. */
	creditsCents: number;
	seeds: number;
	/** Waves to hold in one run of the day's challenge. */
	waves: number;
}

/** What the daily challenge pays, each goal once a day. */
export const DEFENCE_GOALS: readonly DefenceGoal[] = [
	{ creditsCents: 100, seeds: 0, waves: 5 },
	{ creditsCents: 200, seeds: 1, waves: 10 },
	{ creditsCents: 400, seeds: 1, waves: 15 },
];

/** Goals reached by holding `waves` waves. */
export const goalsReached = (waves: number): number =>
	DEFENCE_GOALS.filter((goal) => waves >= goal.waves).length;

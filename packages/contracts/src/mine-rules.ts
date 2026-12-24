// Australium Mine: the helpers, prices and pure rules (titantf/titan#142). The
// server decides with these functions and the page draws with them, so both
// read the same numbers. Zod free: the schemas are in ./mine.
//
// Every number is a whole number. Ore is counted in grains, 10 to one ore, so
// the 10 % a new vein adds is exact as well. Digging counts whole seconds, and
// no store goes past MINE_GRAINS_MAX, far below the largest whole number a
// JavaScript number holds exactly (9,007,199,254,740,991).

/** Grains in one ore. */
export const MINE_GRAINS = 10;
/** The most a mine holds (100 trillion ore); digging adds nothing past it. */
export const MINE_GRAINS_MAX = 1_000_000_000_000_000;

export const MINE_HELPER_IDS = [
	"pickaxe",
	"miniSentry",
	"dispenser",
	"teleporter",
	"sentryGun",
	"payload",
] as const;
export type MineHelperId = (typeof MINE_HELPER_IDS)[number];
export type MineLevels = Record<MineHelperId, number>;

export interface MineHelper {
	/** Percent the price goes up with every level. */
	growth: number;
	id: MineHelperId;
	name: string;
	/** Ore a second every level digs; the Pickaxe makes your own hits stronger. */
	perSecond: number;
	/** Ore the first level costs. */
	price: number;
}

/** In the order the page shows them: by price. */
export const MINE_HELPERS: readonly MineHelper[] = [
	{ growth: 25, id: "pickaxe", name: "Pickaxe", perSecond: 0, price: 20 },
	{
		growth: 20,
		id: "miniSentry",
		name: "Mini-Sentry",
		perSecond: 1,
		price: 50,
	},
	{ growth: 20, id: "dispenser", name: "Dispenser", perSecond: 8, price: 600 },
	{
		growth: 20,
		id: "teleporter",
		name: "Teleporter",
		perSecond: 45,
		price: 5000,
	},
	{
		growth: 20,
		id: "sentryGun",
		name: "Sentry Gun",
		perSecond: 250,
		price: 40_000,
	},
	{
		growth: 20,
		id: "payload",
		name: "Payload cart",
		perSecond: 1400,
		price: 350_000,
	},
];

export const MINE_RULES = {
	/** Credits (cents) one bar pays. */
	barCents: 25,
	/** Percent the next bar of the day costs more than the last. */
	barGrowth: 27,
	/** Ore the first bar of a day takes. */
	barOre: 2500,
	/** Bars a player can smelt in one UTC day. */
	barsPerDay: 60,
	/** Hits that count for every second. */
	hitsPerSecond: 10,
	/** Hits that wait at most, so a bundle that comes in late still counts. */
	hitsWaiting: 50,
	/** Helpers dig this long after the last thing the player did. */
	idleHours: 8,
	/** Levels every helper has. */
	levels: 50,
	/** Hits one request may name. */
	maxBundle: 100,
	/** Percent every new vein adds to the digging speed. */
	veinPercent: 10,
	/** New veins a mine can be blasted open to. */
	veins: 10,
} as const;

const HIT_MS = 1000 / MINE_RULES.hitsPerSecond;
export const MINE_IDLE_MS = MINE_RULES.idleHours * 3_600_000;

export const mineHelper = (id: MineHelperId): MineHelper =>
	MINE_HELPERS.find((helper) => helper.id === id) as MineHelper;

/** Every price of a ladder that goes up by a percentage, rounded up each step. */
function ladder(first: number, percent: number, steps: number): number[] {
	const prices: number[] = [];
	let price = first;
	for (let step = 0; step < steps; step += 1) {
		prices.push(price * MINE_GRAINS);
		price = Math.ceil((price * (100 + percent)) / 100);
	}
	return prices;
}

const HELPER_PRICES = Object.fromEntries(
	MINE_HELPERS.map(({ growth, id, price }) => [
		id,
		ladder(price, growth, MINE_RULES.levels),
	])
) as Record<MineHelperId, number[]>;
const BAR_PRICES = ladder(
	MINE_RULES.barOre,
	MINE_RULES.barGrowth,
	MINE_RULES.barsPerDay
);

const sum = (prices: readonly number[]) =>
	prices.reduce((total, price) => total + price, 0);

/** Grains the next `count` levels of a helper cost; fewer at the top level. */
export const minePrice = (id: MineHelperId, level: number, count = 1): number =>
	sum(HELPER_PRICES[id].slice(level, level + count));

/** Levels of a helper `grains` pay for, up to `most`. */
export function mineLevelsFor(
	id: MineHelperId,
	level: number,
	grains: number,
	most: number = MINE_RULES.levels
): number {
	let left = grains;
	let count = 0;
	for (const price of HELPER_PRICES[id].slice(level, level + most)) {
		if (price > left) {
			break;
		}
		left -= price;
		count += 1;
	}
	return count;
}

/** Grains the next `count` bars take after `done` bars today. */
export const mineBarPrice = (done: number, count = 1): number =>
	sum(BAR_PRICES.slice(done, done + count));

/** Bars `grains` are enough for after `done` bars today. */
export function mineBarsFor(done: number, grains: number): number {
	let left = grains;
	let count = 0;
	for (const price of BAR_PRICES.slice(done)) {
		if (price > left) {
			break;
		}
		left -= price;
		count += 1;
	}
	return count;
}

/** A mine nobody has bought anything for. */
export const emptyLevels = (): MineLevels => ({
	dispenser: 0,
	miniSentry: 0,
	payload: 0,
	pickaxe: 0,
	sentryGun: 0,
	teleporter: 0,
});

/** 10, and one more for every new vein: grains per ore dug. */
const speed = (vein: number) =>
	(MINE_GRAINS * (100 + MINE_RULES.veinPercent * vein)) / 100;

/** Ore one hit digs: one more a Pickaxe level, doubled every ten levels. */
export const mineHitOre = (pickaxe: number): number =>
	(1 + pickaxe) * 2 ** Math.floor(pickaxe / 10);

/** Grains one hit digs. */
export const mineHitGrains = (levels: MineLevels, vein: number): number =>
	mineHitOre(levels.pickaxe) * speed(vein);

/** Grains the helpers dig a second. */
export const mineSecondGrains = (levels: MineLevels, vein: number): number =>
	sum(MINE_HELPERS.map(({ id, perSecond }) => perSecond * levels[id])) *
	speed(vein);

/** Add to a store without going past its end. */
export const mineAdd = (grains: number, more: number): number =>
	Math.min(MINE_GRAINS_MAX, grains + more);

/**
 * What the helpers dug between `since` and `now` (ms): whole seconds, up to
 * eight hours. `since` moves on by exactly the seconds that were counted, so
 * no part of a second is lost or counted twice; past eight hours it is now.
 */
export function mineDug(
	perSecond: number,
	since: number,
	now: number
): { grains: number; seconds: number; since: number; stopped: boolean } {
	const passed = Math.max(0, now - since);
	const stopped = passed >= MINE_IDLE_MS;
	const seconds = Math.floor(Math.min(passed, MINE_IDLE_MS) / 1000);
	return {
		grains: perSecond * seconds,
		seconds,
		since: stopped ? now : since + seconds * 1000,
		stopped,
	};
}

/**
 * How many of `sent` hits count at `now`, and the time they use up. Every hit
 * uses a tenth of a second since the last ones, whichever tab or phone it came
 * from, and at most five seconds wait.
 */
export function mineHits(
	sent: number,
	used: number,
	now: number
): { counted: number; used: number } {
	const from = Math.max(used, now - MINE_RULES.hitsWaiting * HIT_MS);
	const counted = Math.max(
		0,
		Math.min(sent, Math.floor((now - from) / HIT_MS))
	);
	return { counted, used: from + counted * HIT_MS };
}

/** A full mine: every helper at its top level. */
export const mineIsFull = (levels: MineLevels): boolean =>
	MINE_HELPER_IDS.every((id) => levels[id] >= MINE_RULES.levels);

/** Ore dug in this vein from which the rock shows its next picture. */
export const MINE_ROCK_AT = [
	100, 5000, 250_000, 20_000_000, 2_000_000_000,
] as const;

/** How far the rock is dug open, 0 to 5, by the grains dug in this vein. */
export const mineRockStage = (dug: number): number =>
	MINE_ROCK_AT.filter((ore) => dug >= ore * MINE_GRAINS).length;

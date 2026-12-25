/**
 * Smissmas Sleigh Run: the numbers of the game. Lengths are metres, times are
 * ticks. x is across the street, y is up (0 is the height of every chimney's
 * top) and z is along the route. Zod free: the browser, the server's replay
 * and the drawing all read these.
 */

export const SLEIGH = {
	/** Ticks a second. */
	rate: 60,
	/** The sleigh stays inside this box. */
	reach: { high: 7, low: 1.6, side: 8 },
	/** Where the route ends and the last dash begins. */
	routeLength: 2700,
	/** The last dash, from the end of the route to the tree. */
	dashLength: 230,
	/** Metres a second at the start and at the end of the route. */
	speed: { dash: 40, first: 17, last: 34 },
	hearts: 3,
	/** Presents on board at the start, and the most that fit. */
	presents: { first: 10, most: 25 },
	/** A present is this long in the air, so it lands where the ring shows. */
	fallTicks: 42,
	/** Least ticks between two throws. */
	throwTicks: 9,
	/** Nothing hurts for this long after a hit. */
	safeTicks: 100,
} as const;

/** How close a throw has to be: metres across, ticks along. */
export const AIM = {
	hit: { across: 1.75, ticks: 13 },
	perfect: { across: 0.8, ticks: 5 },
} as const;

/** What it is made of on the way, and how big it is to fly into. */
export const HAZARDS = {
	/** A brick chimney stack: rise over it or go round it. */
	stack: { radius: 1.5, top: 4.1 },
	/** A robot with a jetpack that takes presents. */
	thief: { radius: 1.7, sees: 55, speed: 3.4, steals: 3 },
	/** A sentry's rocket flies at the spot where the sleigh was. */
	rocket: { radius: 1.7, sees: 62, ticks: 66 },
	/** A water tower: go round it. */
	tower: { radius: 2.7 },
} as const;

export const PICKUPS = {
	/** Ticks a boost and a star last. */
	boostTicks: 210,
	/** How much faster a boosted sleigh is. */
	boostSpeed: 1.45,
	giftPresents: 1,
	radius: 1.9,
	sackPresents: 5,
	starTicks: 480,
} as const;

export const POINTS = {
	/** Extra for a delivery while boosted. */
	boosted: 50,
	coal: 150,
	coalPerfect: 225,
	deliver: 100,
	/** Each present thrown under the tree, and each heart left there. */
	finalHeart: 1000,
	finalPresent: 200,
	gift: 10,
	perfect: 175,
	/** A thief rammed with a boost. */
	ram: 250,
} as const;

/** Deliveries in a row before the points are worth 2, 3, 4 and 5 times. */
export const COMBO_STEPS = [4, 10, 18, 28] as const;

export const comboTimes = (streak: number): number =>
	1 + COMBO_STEPS.filter((step) => streak >= step).length;

export const SLEIGH_LIMITS = {
	/** A run can still start this long after `start`, while the answer travels. */
	lateStartMs: 5000,
	/** The most changes of course and throws one run may send. */
	maxSteers: 5600,
	maxThrows: 900,
	/** No run is this long: a sleigh cannot stand still. */
	maxTicks: 10_800,
	/** A run must be handed in within this long of its start. */
	runTtlMs: 45 * 60_000,
} as const;

/** Metres a second at `z`, before a boost. */
export function speedAt(z: number): number {
	const { dash, first, last } = SLEIGH.speed;
	const share = z / SLEIGH.routeLength;
	return share >= 1 ? dash : first + (last - first) * Math.max(0, share);
}

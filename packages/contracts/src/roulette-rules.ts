// The rules of the roulette tables (#848): a European wheel with one zero, the
// spots of the board, what each pays and the limits of each table. Read by the
// server and the page. Free of imports (zod-free.test.ts).

/** The tables, by stake. Each has its own round. */
export const ROULETTE_TABLES = ["scrap", "reclaimed", "refined"] as const;
export type RouletteTable = (typeof ROULETTE_TABLES)[number];

export const ROULETTE_TABLE_NAMES: Record<RouletteTable, string> = {
	reclaimed: "Reclaimed",
	refined: "Refined",
	scrap: "Scrap",
};

export interface RouletteLimits {
	/** The least and the most Lucky Coins on one spot. */
	max: number;
	min: number;
	/** The most one player can have on the board in one round. */
	round: number;
}

export const ROULETTE_LIMITS: Record<RouletteTable, RouletteLimits> = {
	reclaimed: { max: 500, min: 10, round: 5000 },
	refined: { max: 5000, min: 100, round: 50_000 },
	scrap: { max: 50, min: 1, round: 500 },
};

/** From the first bet of a round to the spin. */
export const ROULETTE_BETTING_MS = 30_000;
/** Players in one round. */
export const ROULETTE_MAX_PLAYERS = 100;

/** The pockets in the order of the wheel, clockwise from the zero. */
export const ROULETTE_WHEEL: readonly number[] = [
	0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24,
	16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];
export const ROULETTE_POCKETS = 37;

const RED: ReadonlySet<number> = new Set([
	1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

export type RouletteColour = "black" | "green" | "red";

export function rouletteColour(pocket: number): RouletteColour {
	if (pocket === 0) {
		return "green";
	}
	return RED.has(pocket) ? "red" : "black";
}

export type RouletteSpotKind =
	| "column"
	| "corner"
	| "dozen"
	| "even"
	| "line"
	| "split"
	| "straight"
	| "street";

export interface RouletteSpot {
	id: string;
	kind: RouletteSpotKind;
	label: string;
	numbers: readonly number[];
	/** "17 to 1": the coins won for each coin put in, on top of that coin. */
	pays: number;
}

/**
 * What a spot pays: 36 shared by the numbers it covers, minus the coin put in.
 * With 37 pockets that leaves the house 1/37 of every bet, on every spot.
 */
const spot = (
	id: string,
	kind: RouletteSpotKind,
	label: string,
	numbers: readonly number[]
): RouletteSpot => ({
	id,
	kind,
	label,
	numbers,
	pays: 36 / numbers.length - 1,
});

const range = (from: number, to: number, step = 1): number[] =>
	Array.from(
		{ length: Math.floor((to - from) / step) + 1 },
		(_, i) => from + i * step
	);

const NUMBERS = range(1, 36);

function splits(): RouletteSpot[] {
	const pairs = [1, 2, 3].map((n) => [0, n]);
	for (const n of NUMBERS) {
		if (n % 3 !== 0) {
			pairs.push([n, n + 1]);
		}
		if (n <= 33) {
			pairs.push([n, n + 3]);
		}
	}
	return pairs.map((pair) =>
		spot(
			`split-${pair.join("-")}`,
			"split",
			`Split ${pair.join(" and ")}`,
			pair
		)
	);
}

const streets = (): RouletteSpot[] => [
	spot("street-0-1-2", "street", "Trio 0, 1, 2", [0, 1, 2]),
	spot("street-0-2-3", "street", "Trio 0, 2, 3", [0, 2, 3]),
	...range(1, 34, 3).map((n) =>
		spot(`street-${n}`, "street", `Street ${n} to ${n + 2}`, range(n, n + 2))
	),
];

const corners = (): RouletteSpot[] => [
	spot("corner-0", "corner", "First four, 0 to 3", [0, 1, 2, 3]),
	...range(1, 32)
		.filter((n) => n % 3 !== 0)
		.map((n) => {
			const numbers = [n, n + 1, n + 3, n + 4];
			return spot(
				`corner-${n}`,
				"corner",
				`Corner ${numbers.join(", ")}`,
				numbers
			);
		}),
];

const lines = (): RouletteSpot[] =>
	range(1, 31, 3).map((n) =>
		spot(`line-${n}`, "line", `Six line ${n} to ${n + 5}`, range(n, n + 5))
	);

const dozens = (): RouletteSpot[] =>
	[1, 13, 25].map((from, i) =>
		spot(
			`dozen-${i + 1}`,
			"dozen",
			`${from} to ${from + 11}`,
			range(from, from + 11)
		)
	);

const columns = (): RouletteSpot[] =>
	[1, 2, 3].map((from) =>
		spot(
			`column-${from}`,
			"column",
			`Column ${from}, ${from} to ${from + 33}`,
			range(from, from + 33, 3)
		)
	);

const evens = (): RouletteSpot[] => [
	spot("low", "even", "1 to 18", range(1, 18)),
	spot("high", "even", "19 to 36", range(19, 36)),
	spot("even", "even", "Even", range(2, 36, 2)),
	spot("odd", "even", "Odd", range(1, 35, 2)),
	spot(
		"red",
		"even",
		"Red",
		NUMBERS.filter((n) => RED.has(n))
	),
	spot(
		"black",
		"even",
		"Black",
		NUMBERS.filter((n) => !RED.has(n))
	),
];

/** Every spot of the board. */
export const ROULETTE_SPOTS: readonly RouletteSpot[] = [
	...range(0, 36).map((n) =>
		spot(`straight-${n}`, "straight", `Number ${n}`, [n])
	),
	...splits(),
	...streets(),
	...corners(),
	...lines(),
	...dozens(),
	...columns(),
	...evens(),
];

const BY_ID: ReadonlyMap<string, RouletteSpot> = new Map(
	ROULETTE_SPOTS.map((s) => [s.id, s])
);

export const rouletteSpot = (id: string): RouletteSpot | undefined =>
	BY_ID.get(id);

export const isRouletteTable = (value: unknown): value is RouletteTable =>
	ROULETTE_TABLES.includes(value as RouletteTable);

/** What a bet gives back when the wheel stops at `pocket`: 0 when it loses. */
export function roulettePayout(
	spotId: string,
	coins: number,
	pocket: number
): number {
	const on = BY_ID.get(spotId);
	return on?.numbers.includes(pocket) ? coins * (on.pays + 1) : 0;
}

export interface RouletteStake {
	coins: number;
	spot: string;
}

/** Bets on the same spot added up, in the order they were first made. */
export function mergeRouletteBets(
	bets: readonly RouletteStake[]
): RouletteStake[] {
	const sums = new Map<string, number>();
	for (const bet of bets) {
		sums.set(bet.spot, (sums.get(bet.spot) ?? 0) + bet.coins);
	}
	return [...sums].map(([on, coins]) => ({ coins, spot: on }));
}

export const rouletteTotal = (bets: readonly RouletteStake[]): number =>
	bets.reduce((sum, bet) => sum + bet.coins, 0);

/** Why this board is not allowed at the table, or null. `bets` are merged. */
export function rouletteLimitError(
	table: RouletteTable,
	bets: readonly RouletteStake[]
): string | null {
	const { max, min, round } = ROULETTE_LIMITS[table];
	const count = (n: number) => n.toLocaleString("en-US");
	for (const bet of bets) {
		const label = BY_ID.get(bet.spot)?.label;
		if (!label) {
			return "That is not a spot on the board.";
		}
		if (bet.coins < min) {
			return `The smallest bet at this table is ${count(min)}.`;
		}
		if (bet.coins > max) {
			return `The most you can put on one spot here is ${count(max)}.`;
		}
	}
	if (rouletteTotal(bets) > round) {
		return `The most you can bet in one round here is ${count(round)}.`;
	}
	return null;
}

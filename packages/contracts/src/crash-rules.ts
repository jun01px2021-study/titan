// The rules of the crash tables (#155): the crash point, how fast the
// multiplier climbs, what a cash-out pays and the limits of each table. Read by
// the server and the page. Imports ./roulette-rules only (zod-free.test.ts):
// the tables and the limits of a bet are the ones of roulette.
//
// A multiplier is a whole number of hundredths everywhere: 231 is 2.31x.
import {
	isRouletteTable,
	ROULETTE_LIMITS,
	ROULETTE_MAX_PLAYERS,
	ROULETTE_POCKETS,
	ROULETTE_TABLE_NAMES,
	ROULETTE_TABLES,
	type RouletteTable,
} from "./roulette-rules";

/** The tables, by stake. Each has its own round. */
export const CRASH_TABLES = ROULETTE_TABLES;
export type CrashTable = RouletteTable;
export const CRASH_TABLE_NAMES = ROULETTE_TABLE_NAMES;
export const isCrashTable = isRouletteTable;

/** The least and the most Lucky Coins one player can bet in a round. */
export const crashLimits = (
	table: CrashTable
): { max: number; min: number } => {
	const { max, min } = ROULETTE_LIMITS[table];
	return { max, min };
};

/** From the first bet of a round to the takeoff. */
export const CRASH_BETTING_MS = 15_000;
/** Players in one round. */
export const CRASH_MAX_PLAYERS = ROULETTE_MAX_PLAYERS;

/** 1.00x, where every round takes off. */
export const CRASH_START = 100;
/** 100.00x: a round that gets here ends, and pays everybody still in it. */
export const CRASH_TOP = 10_000;
/** 1.01x: the lowest automatic cash-out. */
export const CRASH_MIN_AUTO = 101;

/** The multiplier grows by 8% each second: 2x after 9 s, 100x after a minute. */
const GROWTH = 1.08;

/**
 * The crash point of a draw `u` in [0, 1). A round reaches X or more with a
 * chance of (36/37) / X, so a bet comes back as 36/37 of itself on average, at
 * every target: the table keeps 1/37, as in roulette.
 */
export function crashPoint(u: number): number {
	const point = Math.floor(
		(CRASH_START * (ROULETTE_POCKETS - 1)) / (ROULETTE_POCKETS * (1 - u))
	);
	return Math.min(CRASH_TOP, Math.max(CRASH_START, point));
}

/** The multiplier `ms` after the takeoff. */
export function crashMultiplierAt(ms: number): number {
	if (ms <= 0) {
		return CRASH_START;
	}
	// The tiny addition keeps a rounding error from hiding a full hundredth.
	const raw = CRASH_START * GROWTH ** (ms / 1000) + 1e-9;
	return Math.min(CRASH_TOP, Math.floor(raw));
}

/** The first whole millisecond after the takeoff that shows `multiplier`. */
export function crashTimeOf(multiplier: number): number {
	if (multiplier <= CRASH_START) {
		return 0;
	}
	const target = Math.min(CRASH_TOP, multiplier);
	let ms = Math.ceil(
		(1000 * Math.log(target / CRASH_START)) / Math.log(GROWTH)
	);
	while (ms > 0 && crashMultiplierAt(ms - 1) >= target) {
		ms -= 1;
	}
	while (crashMultiplierAt(ms) < target) {
		ms += 1;
	}
	return ms;
}

/** Whole coins for a cash-out, the bet included; rounded down. */
export const crashPayout = (coins: number, multiplier: number): number =>
	Math.floor((coins * multiplier) / 100);

/** 231 as "2.31x". */
export const crashText = (multiplier: number): string =>
	`${(multiplier / 100).toFixed(2)}x`;

/** Why this bet is not allowed at the table, or null. */
export function crashLimitError(
	table: CrashTable,
	coins: number
): string | null {
	const { max, min } = crashLimits(table);
	if (coins < min) {
		return `The smallest bet at this table is ${min.toLocaleString("en-US")}.`;
	}
	if (coins > max) {
		return `The most you can bet here is ${max.toLocaleString("en-US")}.`;
	}
	return null;
}

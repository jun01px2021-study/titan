/**
 * Smissmas Sleigh Run: when it can be played. Every December (UTC), from the
 * 1st at 00:00 to the end of the 31st, and never outside it. Nothing here
 * names a year: next December opens by itself, with boards of its own. Zod
 * free, so the page and the server read one calendar.
 */
import { hash32 } from "./climb-rng";

const DAY_MS = 86_400_000;
/** December, as `Date` counts months. */
const DECEMBER = 11;

export interface SleighSeason {
	/** When the season of `year` closes: 1 January, 00:00 UTC. */
	closesAt: Date;
	open: boolean;
	/** When it opens (again): this year's or next year's 1 December. */
	opensAt: Date;
	/** The season being played, or the last one that was. */
	year: number;
}

const firstOfDecember = (year: number) => new Date(Date.UTC(year, DECEMBER, 1));

export function sleighSeason(now: Date): SleighSeason {
	const calendarYear = now.getUTCFullYear();
	const open = now.getUTCMonth() === DECEMBER;
	const year = open ? calendarYear : calendarYear - 1;
	return {
		closesAt: new Date(Date.UTC(year + 1, 0, 1)),
		open,
		opensAt: firstOfDecember(calendarYear),
		year,
	};
}

export const isSleighOpen = (now: Date): boolean => sleighSeason(now).open;

/** The first December the game was played in. */
export const FIRST_SLEIGH_YEAR = 2026;

/** Every season that has boards at `now`, the newest first. */
export function sleighYears(now: Date): number[] {
	const { year } = sleighSeason(now);
	return Array.from(
		{ length: Math.max(0, year - FIRST_SLEIGH_YEAR + 1) },
		(_, back) => year - back
	);
}

/** Today's route: the number of its UTC day since 1970. */
export const sleighDay = (now: Date): number =>
	Math.floor(now.getTime() / DAY_MS);

/** The route of a day, the same for everyone. */
export const sleighDaySeed = (day: number): number => hash32(`sleigh:${day}`);

/** A route can still be started this long after its day has ended. */
export const SLEIGH_DAY_GRACE_MS = 5 * 60_000;

/** The route of the day a run may start on at `now`: today's, or yesterday's
 * in the first minutes after midnight. Null for any other day. */
export function acceptSleighDay(day: number, now: Date): number | null {
	if (day === sleighDay(now)) {
		return day;
	}
	const before = new Date(now.getTime() - SLEIGH_DAY_GRACE_MS);
	return day === sleighDay(before) ? day : null;
}

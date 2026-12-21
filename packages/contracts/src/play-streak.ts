/**
 * The play streak rule (#859), one copy for the API (the fire on avatars,
 * apps/server play-streaks.ts) and the website (the profile's activity graph,
 * apps/web graph-model.ts). Days are UTC days.
 *
 * - A day with play on titan.tf servers adds one day to the streak.
 * - A missed day takes one day off, never below 0: a 10-day streak with one
 *   missed day is 9, with three missed days 7.
 * - Today is no miss while it is still empty: it counts once played.
 */

const DAY_MS = 86_400_000;

/** Days since 1 Jan 1970 of a UTC time. */
export const dayNumber = (time: number): number => Math.floor(time / DAY_MS);

/** Days since 1 Jan 1970 of a "YYYY-MM-DD" (UTC) date. */
export const dateDayNumber = (date: string): number =>
	dayNumber(Date.parse(`${date}T00:00:00Z`));

export interface PlayStreak {
	/** The highest the streak reached. */
	best: number;
	/** The streak today. */
	current: number;
}

/**
 * The streak on `today` from the days with play (day numbers, any order;
 * repeats and days after `today` are ignored). Before the first day with play
 * the streak is 0, so the oldest day given starts it.
 */
export function playStreak(days: Iterable<number>, today: number): PlayStreak {
	const sorted = [...new Set(days)]
		.filter((day) => day <= today)
		.sort((a, b) => a - b);
	let streak = 0;
	let best = 0;
	let last: number | null = null;
	for (const day of sorted) {
		if (last !== null) {
			streak = Math.max(0, streak - (day - last - 1));
		}
		streak += 1;
		best = Math.max(best, streak);
		last = day;
	}
	if (last === null) {
		return { best: 0, current: 0 };
	}
	// The days missed since the last play, today not among them.
	const missed = Math.max(0, today - last - 1);
	return { best, current: Math.max(0, streak - missed) };
}

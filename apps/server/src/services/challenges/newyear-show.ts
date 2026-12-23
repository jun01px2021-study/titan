// When a player can have been at an hourly New Year fireworks show (#1684): the
// 27 midnights go round the world from UTC+14 (31 December, 10:00 UTC) to
// UTC-12 (1 January, 12:00 UTC), one on every full hour
// (titan-seasonal/newyear_pure.sp). The game counts players for ten minutes
// after each; the rest of the quarter is for its counters to arrive.
import { NEWYEAR_SHOW } from "./mode-modules";

const HOUR_MS = 3_600_000;
const COUNTS_MS = 15 * 60_000;
const FIRST_ZONE = 14;
const LAST_ZONE = -12;

/** Is `at` in the first quarter of an hour after one of the 27 midnights? */
export function isNewYearShowTime(at: Date): boolean {
	const time = at.getTime();
	const near = new Date(time + 7 * 24 * HOUR_MS);
	const newYear = Date.UTC(near.getUTCFullYear(), 0, 1);
	const since = time - (newYear - FIRST_ZONE * HOUR_MS);
	const shows = FIRST_ZONE - LAST_ZONE + 1;
	return since >= 0 && since < shows * HOUR_MS && since % HOUR_MS < COUNTS_MS;
}

/** Can progress of this objective happen at `at`? Any time, but for the shows. */
export const countsAtTime = (module: string, at: Date): boolean =>
	module !== NEWYEAR_SHOW || isNewYearShowTime(at);

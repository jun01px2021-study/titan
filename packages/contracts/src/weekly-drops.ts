// The weekly item drops (#157): a player who plays gets this many item drops a
// week for sure. It is a guarantee, not a limit: more can drop by chance. Zod
// free: client bundles import it.

/** Sure drops a week until staff set another number. */
export const WEEKLY_DROPS_DEFAULT = 7;

/** The most staff can set: three a day. */
export const WEEKLY_DROPS_MAX = 21;

/**
 * Hours of active play in which all of them are due, in even steps: 7 a week
 * is one per 2 hours. At this pace a player gets less than one drop a week
 * more than by chance alone; at half the hours it would be three.
 */
export const WEEKLY_DROPS_HOURS = 14;

/** Why a number was refused (admin form and API, one wording). */
export const WEEKLY_DROPS_HINT = `Use a whole number from 0 to ${WEEKLY_DROPS_MAX}`;

const DIGITS = /^\d{1,2}$/;
const HOUR_SECONDS = 3600;

/** The typed number of weekly drops; null when empty or refused. */
export function weeklyDropsNumber(raw: string): number | null {
	const value = raw.trim();
	return DIGITS.test(value) && Number(value) <= WEEKLY_DROPS_MAX
		? Number(value)
		: null;
}

/** Drops due after this much active play in the week, `goal` at the most. */
export const weeklyDropsDue = (activeSeconds: number, goal: number): number =>
	Math.min(
		goal,
		Math.floor(
			(Math.max(0, activeSeconds) * goal) / (WEEKLY_DROPS_HOURS * HOUR_SECONDS)
		)
	);

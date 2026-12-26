// Counts active play from the playtime reports of the game (#1608, #2001),
// never twice for the same second: a report sent again is not run again (the
// event id), and `until` is how far a player's time has been counted, so two
// sessions at once share the clock.

export interface PlayClock {
	/** Seconds counted and not used yet. */
	seconds: number;
	/** Play time is counted up to here (ms). */
	until: number;
}

/** The clock after one report of `active` seconds in `window`. */
export function countPlay(
	{ seconds, until }: PlayClock,
	report: { active: number; now: Date; window: { from: Date; to: Date } }
): PlayClock {
	const to = Math.min(report.window.to.getTime(), report.now.getTime());
	const from = Math.max(report.window.from.getTime(), until);
	const uncounted = Math.max(0, Math.round((to - from) / 1000));
	return {
		seconds: seconds + Math.min(report.active, uncounted),
		until: Math.max(until, to),
	};
}

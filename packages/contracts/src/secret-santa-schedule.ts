// When Secret Santa runs, apart from ./secret-santa: the site's navigation asks
// it on every page, and only the event's own pages need the rest.
//
// Pure data and functions: web, native and the server import this file.

/** Unopened parcels are delivered this many days after opening day. */
export const SANTA_OPEN_DAYS = 30;

/** Every stage time of one event, ISO strings in UTC. */
export interface SantaSchedule {
	/** Unopened parcels are delivered to their recipients. */
	deliverAt: string;
	/** Recipients can open their parcel. */
	opensAt: string;
	/** Joining closes; the last match runs. */
	signupClosesAt: string;
	/** Joining opens. */
	signupOpensAt: string;
}

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/**
 * The schedule of a year, in UTC: joining opens on 1 Dec at 00:00 and closes
 * on 24 Dec at 23:00 (the last match), gifts open on 25 Dec at 00:00, and
 * unopened ones are delivered SANTA_OPEN_DAYS later.
 */
export function defaultSantaSchedule(year: number): SantaSchedule {
	const dec = (day: number, hour = 0) => Date.UTC(year, 11, day, hour);
	const iso = (ms: number) => new Date(ms).toISOString();
	return {
		deliverAt: iso(dec(25) + SANTA_OPEN_DAYS * DAY_MS),
		opensAt: iso(dec(25)),
		signupClosesAt: iso(dec(24, 23)),
		signupOpensAt: iso(dec(1)),
	};
}

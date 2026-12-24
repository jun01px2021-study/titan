/**
 * Staff console: the map of the week (`/api/servers/admin/map-week*`,
 * titantf/titan#377). Staff pick a map for a week, or it comes from a list
 * they keep; while the switch is on, map pools get it for that week. No zod
 * here: the web page and the database model import this file.
 */
import { DAY_MS, utcWeek, utcWeekStart } from "./utc-day";

/** Most maps in the list the weeks go through. */
export const MAP_WEEK_LIST_MAX = 100;
/** How many weeks after this one staff can pick a map for. */
export const MAP_WEEKS_AHEAD = 8;
/** How often the job looks at the pools. */
export const MAP_WEEK_CHECK_MINUTES = 5;

/** Who chose a week's map: a person, or the list by itself. */
export const MAP_WEEK_SOURCES = ["list", "staff"] as const;
export type MapWeekSource = (typeof MAP_WEEK_SOURCES)[number];

/**
 * A map pool and the week's map.
 * - `added`: the map was put in, and comes out again after the week.
 * - `had`: the pool had it already, so nothing changes, now or later.
 * - `removed`: it was put in and is out again.
 * - `skipped`: not put in; the message says why.
 */
export const MAP_WEEK_POOL_STATES = [
	"added",
	"had",
	"removed",
	"skipped",
] as const;
export type MapWeekPoolState = (typeof MAP_WEEK_POOL_STATES)[number];

export interface MapWeekPool {
	at: string | null;
	map: string;
	message: string;
	name: string;
	poolId: string;
	state: MapWeekPoolState;
}

export interface MapWeekChoice {
	by: MapWeekSource;
	map: string;
	/** The Monday the week starts on, "2026-12-21". */
	week: string;
}

/** GET /map-week */
export interface StaffMapWeek {
	/** This week's map and the ones staff picked for coming weeks. */
	choices: MapWeekChoice[];
	/** Maps the weeks go through, in order; empty: chosen by itself. */
	list: string[];
	/** Pools get the map of the week. Off until an admin switches it on. */
	live: boolean;
	pools: MapWeekPool[];
	/** The Monday of this week. */
	week: string;
}

/** This week and the coming ones staff can pick a map for. */
export function mapWeeksToPick(now: Date): string[] {
	const start = utcWeekStart(now).getTime();
	return Array.from({ length: MAP_WEEKS_AHEAD + 1 }, (_, index) =>
		utcWeek(new Date(start + index * 7 * DAY_MS))
	);
}

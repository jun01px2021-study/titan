import type { Route } from "next";

// The address alone, apart from mission-times.ts: a kept weapon links to its
// mission from every item page, which needs none of the records' code.

/** The MvM records page (#1443). */
export const MISSIONS_PATH = "/leaderboards/missions";

/** The records of one mission, with nothing filtered. */
export const missionPath = (id: string): Route =>
	`${MISSIONS_PATH}/${encodeURIComponent(id)}` as Route;

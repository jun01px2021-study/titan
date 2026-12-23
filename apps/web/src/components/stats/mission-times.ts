import type {
	MissionTimeMission,
	MissionTimePlayer,
	MissionTimeRow,
} from "@hype/contracts/mission-times";
import type { Route } from "next";

import { countLabel } from "@/lib/format";
import { listHref } from "@/lib/search-query";

import { formatRaceTime } from "./format";

/** The MvM records page (#1443). */
export const MISSION_TIMES_PATH = "/leaderboards/missions";

/** The missions of a map with their records; `!times` in the game opens it. */
export const missionMapHref = (map: string): Route =>
	listHref(MISSION_TIMES_PATH, { map: map.toLowerCase() }) as Route;

/** What a mission's records are narrowed to. */
export interface MissionChoice {
	season?: number | null;
	team?: number | null;
	/** Without it the API picks: normal, or x1000 when it has no other time. */
	x1000?: boolean;
}

/** The records of one mission. */
export const missionTimesHref = (
	id: string,
	{ season, team, x1000 }: MissionChoice = {}
): Route =>
	listHref(`${MISSION_TIMES_PATH}/${encodeURIComponent(id)}`, {
		season,
		team,
		x1000: x1000 === undefined ? null : Number(x1000),
	}) as Route;

/** A run's time in whole seconds: "04:12", "01:04:12". */
export const missionTime = (seconds: number): string =>
	formatRaceTime(seconds, 0);

/** "Solo", "4 players". */
export const teamLabel = (size: number): string =>
	size === 1 ? "Solo" : countLabel(size, "player");

/** A mission's fastest time; it says so when that is an x1000 one. */
export function bestTime({
	bestSeconds,
	x1000BestSeconds,
}: Pick<MissionTimeMission, "bestSeconds" | "x1000BestSeconds">):
	| string
	| null {
	if (bestSeconds !== null) {
		return missionTime(bestSeconds);
	}
	return x1000BestSeconds === null
		? null
		: `${missionTime(x1000BestSeconds)} (x1000)`;
}

const STEAM_ID64 = /^\d{17}$/;

/**
 * Whether a player can be named. Runs of the first years were saved with the
 * last digit of the Steam ID cut off, which leads to nobody.
 */
export const isNamed = ({ player, steamId }: MissionTimePlayer): boolean =>
	Boolean(player) || STEAM_ID64.test(steamId);

/** "Joined midway, 7 of 10 waves"; `null` for a player of the whole run. */
export function joinedMidway(
	{ wavesPlayed }: MissionTimePlayer,
	waves: number | undefined
): string | null {
	return wavesPlayed !== undefined && waves !== undefined && wavesPlayed < waves
		? `Joined midway, ${wavesPlayed} of ${waves} waves`
		: null;
}

/** Which extra columns a board has: only what its runs were saved with. */
export const runColumns = (rows: readonly MissionTimeRow[]) => ({
	creditGrade: rows.some((row) => row.creditGrade !== undefined),
	lostTries: rows.some((row) => row.lostTries > 0),
	stars: rows.some((row) => row.stars !== undefined),
});

import {
	MISSION_TIME_GROUPS,
	type MissionBestTimes,
	type MissionTimePlayer,
	type MissionTimeRow,
	openingGroup,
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
	/** Runs with the extended upgrades. */
	extended?: boolean;
	season?: number | null;
	team?: number | null;
	/** Without this and `extended` the API picks the first group with a time. */
	x1000?: boolean;
}

/** The records of one mission. */
export const missionTimesHref = (
	id: string,
	{ extended, season, team, x1000 }: MissionChoice = {}
): Route =>
	listHref(`${MISSION_TIMES_PATH}/${encodeURIComponent(id)}`, {
		season,
		team,
		x1000: x1000 === undefined ? null : Number(x1000),
		...(extended ? { extended: 1, x1000: x1000 ? 1 : null } : {}),
	}) as Route;

/** A run's time in whole seconds: "04:12", "01:04:12". */
export const missionTime = (seconds: number): string =>
	formatRaceTime(seconds, 0);

/** "Solo", "4 players". */
export const teamLabel = (size: number): string =>
	size === 1 ? "Solo" : countLabel(size, "player");

/** A mission's fastest time; it says so when that is not a normal one. */
export function bestTime(mission: MissionBestTimes): string | null {
	const group = openingGroup(mission);
	const seconds = mission[group.best];
	if (seconds === null) {
		return null;
	}
	return group === MISSION_TIME_GROUPS[0]
		? missionTime(seconds)
		: `${missionTime(seconds)} (${group.label.toLowerCase()})`;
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

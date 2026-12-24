// Wire shapes of the MvM records (#1443):
// GET /api/stats/leaderboards/missions (the missions) and
// GET /api/stats/leaderboards/missions/board (the runs of one).
import type { MissionTier } from "./staff-map-pools";
import type { PlayerRef } from "./stats";

/** A player of a finished run or a won wave. */
export interface MissionTimePlayer {
	/** `null` for a SteamID with no site profile. */
	player: PlayerRef | null;
	steamId: string;
	/** Waves of the run they played; fewer than `waves` means they joined midway. */
	wavesPlayed?: number;
}

/** A won wave of one run. */
export interface MissionRunWave {
	/** Wave start to wave end, of the try that won it. */
	seconds: number;
	/** Absent when the wave was saved without them. */
	stars?: number;
	wave: number;
}

/** One finished run: a team's best time on the mission. */
export interface MissionTimeRow {
	/** ISO time the mission was finished. */
	completedAt: string;
	/** The run's credit grade; absent when the run was saved without one. */
	creditGrade?: string;
	/** Tries of a wave the team lost. They are not in the time. */
	lostTries: number;
	/** The team at the finish. */
	players: MissionTimePlayer[];
	rank: number;
	/** The won waves added up: no breaks, no lost tries. */
	seconds: number;
	/** The run's stars; absent when the run was saved without them. */
	stars?: number;
	/** Players of the run: what `team` picks. */
	teamSize: number;
	/** Waves the mission has; absent when the run was saved without them. */
	waves?: number;
	/** Each won wave of the run, in order. */
	waveTimes: MissionRunWave[];
}

/**
 * A run from before the ranked rules, or one whose waves were not all saved.
 * `seconds` is the whole run, breaks and lost tries included, so it has no rank.
 */
export type MissionOlderRun = Pick<
	MissionTimeRow,
	"completedAt" | "players" | "seconds" | "teamSize"
>;

/** The best ranked time of one wave of a mission. */
export interface MissionWaveBest extends MissionRunWave {
	/** ISO time the wave was won. */
	completedAt: string;
	players: MissionTimePlayer[];
	teamSize: number;
}

/** A mission with records, or one that waits for its first. */
export interface MissionTimeMission {
	/** The fastest ranked time at normal difficulty, `null` without one. */
	bestSeconds: number | null;
	/** The same with the extended upgrades. */
	extendedBestSeconds: number | null;
	/** The same at x1000 with the extended upgrades. */
	extendedX1000BestSeconds: number | null;
	/** Its popfile name, lower case: `mvm_coaltown_advanced`. */
	id: string;
	/** Map name, lower case. */
	map: string;
	name: string;
	/** Ranked runs, all groups together. */
	runs: number;
	tier: MissionTier;
	/** `null` when nobody knows it yet. */
	waves: number | null;
	/** The fastest ranked time at x1000, `null` when nobody finished it there. */
	x1000BestSeconds: number | null;
}

/** Runs that are compared with each other: each group has its own board. */
export const MISSION_TIME_GROUPS = [
	{ best: "bestSeconds", extended: false, label: "Normal", x1000: false },
	{ best: "x1000BestSeconds", extended: false, label: "x1000", x1000: true },
	{
		best: "extendedBestSeconds",
		extended: true,
		label: "Extended upgrades",
		x1000: false,
	},
	{
		best: "extendedX1000BestSeconds",
		extended: true,
		label: "x1000, extended upgrades",
		x1000: true,
	},
] as const;

export type MissionTimeGroup = (typeof MISSION_TIME_GROUPS)[number];

/** The best time of each group. */
export type MissionBestTimes = Pick<
	MissionTimeMission,
	MissionTimeGroup["best"]
>;

/** The group of a run or a board. */
export const missionTimeGroup = (
	x1000 = false,
	extended = false
): MissionTimeGroup =>
	MISSION_TIME_GROUPS.find(
		(group) => group.x1000 === x1000 && group.extended === extended
	) ?? MISSION_TIME_GROUPS[0];

/** The group a mission's page opens with: the first one with a time. */
export const openingGroup = (mission: MissionBestTimes): MissionTimeGroup =>
	MISSION_TIME_GROUPS.find(({ best }) => typeof mission[best] === "number") ??
	MISSION_TIME_GROUPS[0];

/** A map with missions. */
export interface MissionTimeMap {
	map: string;
	missions: number;
	/** Of them, the missions with a ranked time. */
	timed: number;
}

/** GET /api/stats/leaderboards/missions. */
export interface MissionTimesList {
	/** The map's missions; without a map every mission with a ranked time. */
	items: MissionTimeMission[];
	map: string | null;
	/** Every map with missions, the ones with times first. */
	maps: MissionTimeMap[];
}

/** A season to pick. */
export interface MissionTimeSeason {
	name: string;
	number: number;
}

/** GET /api/stats/leaderboards/missions/board: the fastest 25 teams. */
export interface MissionTimesBoard {
	/** The board shown is the one of runs with the extended upgrades. */
	extended: boolean;
	items: MissionTimeRow[];
	mission: MissionTimeMission;
	/** Every mission of the same map. */
	missions: MissionTimeMission[];
	/** Runs without a rank, the fastest 25 teams, at the same choices. */
	older: MissionOlderRun[];
	/** The season shown, `null` for all time. */
	season: number | null;
	/** Every season to pick, newest first. */
	seasons: MissionTimeSeason[];
	/** The team size shown, `null` for any. */
	team: number | null;
	/** Team sizes with ranked runs in this group. */
	teams: number[];
	/** The best time of each wave, at the same choices. */
	waves: MissionWaveBest[];
	/** The board shown is the one of x1000 runs, a difficulty of its own. */
	x1000: boolean;
}

/** A player's best ranked time on a mission, in one group. */
export interface PlayerMissionTime {
	/** ISO time the mission was finished. */
	completedAt: string;
	/** Played with the extended upgrades. */
	extended: boolean;
	/** The mission's popfile name, lower case. */
	id: string;
	map: string;
	name: string;
	/** Nobody was faster in this group. */
	record: boolean;
	seconds: number;
	/** Absent when the run was saved without them. */
	stars?: number;
	teamSize?: number;
	x1000: boolean;
}

/** GET /api/social/profiles/:steamId/missions: records first, then newest. */
export interface PlayerMissionTimes {
	/** The first 12. */
	items: PlayerMissionTime[];
	/** Missions with a time, each group on its own. */
	total: number;
}

// The MvM records for the in-game menu (#1913), out of what the site's pages
// read (services/stats/mission-*): the same runs, times and stars, in answers
// as small as a menu. titan-mvm asks for them (titan-mvm/records.sp).
import { plainPlayerName } from "@hype/contracts/colour-codes";
import {
	MISSION_TIME_GROUPS,
	type MissionTimeMission,
} from "@hype/contracts/mission-times";
import type { PlayerRef } from "@hype/contracts/stats";
import { type mongoose, NovusMissionCompletionModel } from "@hype/db";
import type {
	MvmRecordsBoard,
	MvmRecordsList,
	MvmRecordsRun,
} from "@hype/game-contract";

import {
	missionId,
	missionRecords,
	missionTimesList,
	playedMissions,
	rowsOf,
} from "../../stats/mission-records";
import { missionRunDetail } from "../../stats/mission-run";
import { missionTimesBoard } from "../../stats/mission-times";
import { exactMs, NOT_AFK, type SavedTime } from "./mvm-times";

type Decorate = (players: PlayerRef[]) => Promise<unknown>;

/** Rows of a list: more than a player pages through. */
const PLAYED_ROWS = 70;
const MAP_ROWS = 100;
const FOUND_ROWS = 40;
/** Runs of a mission. */
const BOARD_ROWS = 10;
/** Names of a run's players. */
const RUN_PLAYERS = 40;

const NO_NAME = "Unknown player";

const nameOf = (player: PlayerRef | null | undefined): string =>
	plainPlayerName(player?.name) || NO_NAME;

/** "Name", or "Name +2" for a team of three. */
function teamName(
	players: readonly { player: PlayerRef | null }[],
	teamSize: number
): string {
	const known = players.find(({ player }) => plainPlayerName(player?.name));
	const others = teamSize > 1 ? ` +${teamSize - 1}` : "";
	return `${nameOf(known?.player)}${others}`;
}

/** A time as the plugin reads it. */
const timeOf = (saved: {
	exact?: boolean;
	seconds: number;
	stars?: unknown;
}) => ({
	ms: exactMs({ exact: saved.exact, time: saved.seconds }) ?? 0,
	seconds: Math.round(saved.seconds),
	stars: typeof saved.stars === "number" ? saved.stars : 0,
});

/* --------------------------------- missions -------------------------------- */

/** What the search skips: the same letters count as in the plugin's (titan/search.inc). */
const SIGNS = /[^a-z0-9\u0080-\uffff]/g;
const SPACES = /\s+/;
const plain = (text: string) => text.toLowerCase().replace(SIGNS, "");

/** Every mission with all the typed words in its name, its file or its map. */
async function foundMissions(typed: string): Promise<MissionTimeMission[]> {
	const words = typed.split(SPACES).map(plain).filter(Boolean);
	if (words.length === 0) {
		return [];
	}
	return [...(await missionRecords()).values()]
		.filter(({ id, map, name }) => {
			const text = [name, id, map].map(plain).join("|");
			return words.every((word) => text.includes(word));
		})
		.sort((a, b) => b.runs - a.runs || a.name.localeCompare(b.name))
		.slice(0, FOUND_ROWS);
}

/**
 * The missions a search finds, those of a map, or without both the ones with
 * ranked runs, most played first.
 */
export async function recordMissions({
	map,
	q,
}: {
	map?: string;
	q?: string;
}): Promise<MvmRecordsList> {
	const missions = q
		? await foundMissions(q)
		: (await missionTimesList(map)).items.slice(
				0,
				map ? MAP_ROWS : PLAYED_ROWS
			);
	return {
		items: missions.map((mission) => ({
			id: mission.id,
			map: mission.map,
			name: mission.name,
			runs: mission.runs,
			stars: Math.max(0, ...Object.values(mission.stars ?? {})),
		})),
	};
}

/* ---------------------------------- board ---------------------------------- */

interface OwnRow extends SavedTime {
	sessionId: mongoose.Types.ObjectId;
	stars?: unknown;
	teamSize?: number;
}

/** A player's fastest ranked run of these rows that counts for them (#1985). */
async function ownBest(
	rows: ReturnType<typeof rowsOf>,
	steamId: string
): Promise<MvmRecordsBoard["own"]> {
	const [own] = await NovusMissionCompletionModel.aggregate<OwnRow>([
		{ $match: { ...rows, ...NOT_AFK, steamId } },
		{ $sort: { time: 1, completedAt: 1, _id: 1 } },
		{ $limit: 1 },
		{
			$project: {
				_id: 0,
				exact: 1,
				sessionId: 1,
				stars: 1,
				teamSize: 1,
				time: 1,
			},
		},
	]);
	return own
		? {
				...timeOf({ exact: own.exact, seconds: own.time, stars: own.stars }),
				id: String(own.sessionId),
				team: own.teamSize ?? 1,
			}
		: null;
}

/**
 * The best runs of a mission, the best time of each wave and the player's own
 * best. A mission nobody knows has none of them. `decorate` must be the one of
 * the site's board, which shares its cache.
 */
export async function recordBoard(
	wanted: {
		extended?: boolean;
		mission: string;
		steamId?: string;
		team?: number;
		x1000?: boolean;
	},
	decorate: Decorate
): Promise<MvmRecordsBoard> {
	const { steamId, ...choice } = wanted;
	const id = missionId({ map: "", popfile: wanted.mission });
	if (!(await missionRecords()).has(id)) {
		return {
			extended: wanted.extended ?? false,
			groups: [],
			mission: { id, map: "", name: id },
			own: null,
			runs: [],
			teams: [],
			waves: [],
			x1000: wanted.x1000 ?? false,
		};
	}
	const [board, everyone] = await Promise.all([
		missionTimesBoard({ ...choice, mission: id }, decorate),
		playedMissions(),
	]);
	const { extended, mission, x1000 } = board;
	const played = everyone.get(id);
	const own =
		steamId && played
			? await ownBest(
					rowsOf({
						extended,
						invalid: false,
						savedAs: played.savedAs,
						span: null,
						team: board.team,
						version: null,
						x1000,
					}),
					steamId
				)
			: null;
	return {
		extended,
		groups: MISSION_TIME_GROUPS.filter(
			({ best }) => played?.best[best] !== undefined
		).map((group) => ({ extended: group.extended, x1000: group.x1000 })),
		mission: { id, map: mission.map, name: mission.name },
		own,
		runs: board.items.slice(0, BOARD_ROWS).map((run) => ({
			...timeOf(run),
			id: run.id,
			team: run.teamSize,
			who: teamName(run.players, run.teamSize),
		})),
		teams: board.teams,
		waves: board.waves.map((wave) => ({
			...timeOf(wave),
			wave: wave.wave,
			who: teamName(wave.players, wave.teamSize),
		})),
		x1000,
	};
}

/* ----------------------------------- run ----------------------------------- */

/** One run; 404 for one nobody finished. */
export async function recordRun(
	id: string,
	decorate: Decorate
): Promise<MvmRecordsRun> {
	const run = await missionRunDetail(id, decorate);
	// A wave won twice in a game counts as it was won last, as on the board.
	const won = new Map(
		run.tries.filter((one) => one.won).map((one) => [one.wave, one])
	);
	return {
		...timeOf({ ...run, seconds: run.seconds ?? 0 }),
		at: Math.floor(Date.parse(run.completedAt) / 1000),
		id: run.id,
		lostTries: run.lostTries,
		mission: { id: run.mission.id, name: run.mission.name },
		players: run.players.slice(0, RUN_PLAYERS).map((p) => nameOf(p.player)),
		team: run.teamSize,
		waves: [...won.values()]
			.sort((a, b) => a.wave - b.wave)
			.map((one) => ({ ...timeOf(one), wave: one.wave })),
	};
}

// The records of one MvM mission (#1443): the fastest teams with the waves of
// their run, and the best time of each wave. Read only, straight from the
// recorder's rows (`novus_mission_completions`, `novus_waves`: one per player).
// Which missions there are, and what a ranked row is: ./mission-records.
import {
	type MissionOlderRun,
	type MissionRunWave,
	type MissionTimeRow,
	type MissionTimesBoard,
	type MissionWaveBest,
	missionTimeGroup,
	openingGroup,
} from "@hype/contracts/mission-times";
import type { PlayerRef } from "@hype/contracts/stats";
import {
	type mongoose,
	NovusMissionCompletionModel,
	NovusWaveModel,
	ProfileModel,
} from "@hype/db";

import { notFound } from "../../lib/http";
import { listSeasons } from "../progression/seasons/seasons";
import { missionNow } from "../servers/map-pools/renames";
import { cached } from "./cache";
import {
	missionRecords,
	missionsOfMap,
	OLDER,
	playedMissions,
	RANKED,
	type SavedAs,
} from "./mission-records";
import {
	addNameTags,
	PLAYER_PROJECTION,
	type ProfileLean,
	playerRef,
} from "./player-ref";

type Id = mongoose.Types.ObjectId;

/** Teams on a board. */
export const MISSION_TIME_ROWS = 25;
/** The fastest completion rows read for a board (one per player of a run). */
const MAX_ROWS = 5000;
/** Waves read for the best time of each. */
const MAX_WAVES = 200;
const BOARD_CACHE_MS = 60_000;

/* ---------------------------------- order --------------------------------- */

export interface MissionRun {
	completedAt: Date;
	creditGrade?: string;
	/** The team at the finish, lowest SteamID first. */
	players: { steamId: string; wavesPlayed?: number }[];
	seconds: number;
	/** The run's game, which its waves are saved under. */
	sessionId: Id;
	stars?: number;
	teamSize: number;
	/** Waves the mission has. */
	waves?: number;
}

/** Board order: faster first, then the team that did it first. */
export const byTime = (a: MissionRun, b: MissionRun): number =>
	a.seconds - b.seconds || a.completedAt.getTime() - b.completedAt.getTime();

/** The best run of each team, fastest first (a team is the same players). */
export function bestPerTeam(runs: readonly MissionRun[]): MissionRun[] {
	const best = new Map<string, MissionRun>();
	for (const run of runs.toSorted(byTime)) {
		const team = run.players.map((player) => player.steamId).join(",");
		if (!best.has(team)) {
			best.set(team, run);
		}
	}
	return [...best.values()].slice(0, MISSION_TIME_ROWS);
}

/* ---------------------------------- runs ---------------------------------- */

/** A completion row's fields a run is made of. */
interface RunRow {
	completedAt: Date;
	creditGrade?: unknown;
	stars?: unknown;
	steamId: string;
	teamSize?: unknown;
	time: number;
	waves?: unknown;
	wavesPlayed?: unknown;
}

type NumberField = "stars" | "teamSize" | "waves";

/** The first number a run's rows have in a field. */
const numberIn = (rows: readonly RunRow[], key: NumberField) =>
	rows
		.map((row) => row[key])
		.find((value): value is number => typeof value === "number");

/** One run from its rows. The recorder saves the same run fields on each. */
export function toRun(
	sessionId: Id,
	rows: readonly [RunRow, ...RunRow[]]
): MissionRun {
	const [first] = rows;
	const stars = numberIn(rows, "stars");
	const waves = numberIn(rows, "waves");
	const grade = rows
		.map((row) => row.creditGrade)
		.find((value) => typeof value === "string" && value !== "");
	const players = new Map(
		rows.map(({ steamId, wavesPlayed }) => [
			steamId,
			{
				steamId,
				...(typeof wavesPlayed === "number" ? { wavesPlayed } : {}),
			},
		])
	);
	return {
		completedAt: first.completedAt,
		players: [...players.values()].sort((a, b) =>
			a.steamId.localeCompare(b.steamId)
		),
		seconds: first.time,
		sessionId,
		teamSize: numberIn(rows, "teamSize") ?? players.size,
		...(typeof grade === "string" ? { creditGrade: grade } : {}),
		...(stars === undefined ? {} : { stars }),
		...(waves === undefined ? {} : { waves }),
	};
}

/** What a board shows of a mission. */
interface Choice {
	/** Runs with the extended upgrades, or the ones without. */
	extended: boolean;
	/** Every way the mission's rows name it. */
	savedAs: SavedAs[];
	/** Runs and waves of this time only. */
	span: { $gte: Date; $lt: Date } | null;
	team: number | null;
	x1000: boolean;
}

const missionIn = (savedAs: readonly SavedAs[]) =>
	savedAs.map(({ map, popfile }) => ({ map, popfile }));

const rowsOf = ({ extended, savedAs, team, x1000 }: Choice) => ({
	...RANKED,
	$or: missionIn(savedAs),
	extendedUpgrades: extended || { $ne: true },
	x1000,
	...(team === null ? {} : { teamSize: team }),
});

/** The runs of these rows, in the time asked for. */
async function runsOf(
	match: Record<string, unknown>,
	span: Choice["span"]
): Promise<MissionRun[]> {
	const runs = await NovusMissionCompletionModel.aggregate<{
		_id: Id;
		rows: [RunRow, ...RunRow[]];
	}>([
		{ $match: { ...match, ...(span ? { completedAt: span } : {}) } },
		{ $sort: { time: 1, completedAt: 1, _id: 1 } },
		{ $limit: MAX_ROWS },
		{
			$group: {
				_id: "$sessionId",
				rows: {
					$push: {
						completedAt: "$completedAt",
						creditGrade: "$creditGrade",
						stars: "$stars",
						steamId: "$steamId",
						teamSize: "$teamSize",
						time: "$time",
						waves: "$waves",
						wavesPlayed: "$wavesPlayed",
					},
				},
			},
		},
	]);
	return runs.map((run) => toRun(run._id, run.rows));
}

/** The best run of each team. */
const readRuns = async (choice: Choice) =>
	bestPerTeam(await runsOf(rowsOf(choice), choice.span));

/** The best run of each team from before the rules, whose rows say less. */
async function readOlder({ extended, savedAs, span, team, x1000 }: Choice) {
	if (extended) {
		return [];
	}
	const runs = await runsOf(
		{ ...OLDER, $or: missionIn(savedAs), x1000: x1000 || { $ne: true } },
		span
	);
	return bestPerTeam(
		runs.filter((run) => team === null || run.teamSize === team)
	);
}

/* ---------------------------------- waves --------------------------------- */

/** A wave row's fields that are read. */
interface WaveRow {
	playedAt: Date;
	sessionId: Id;
	/** Saved since #1483. */
	stars?: unknown;
	steamId: string;
	teamSize?: unknown;
	time: number;
	wave: number;
}

const WAVE_FIELDS = {
	_id: 0,
	playedAt: 1,
	sessionId: 1,
	stars: 1,
	steamId: 1,
	teamSize: 1,
	time: 1,
	wave: 1,
} as const;

const runWave = ({ stars, time, wave }: WaveRow): MissionRunWave => ({
	seconds: time,
	wave,
	...(typeof stars === "number" ? { stars } : {}),
});

/** The waves played in a run's game. */
interface Game {
	/** Each lost try once: its wave and when it ended. */
	lost: Set<string>;
	won: Map<number, MissionRunWave>;
}

/** The waves of each run, by its game. */
async function wavesOf(
	runs: readonly MissionRun[]
): Promise<Map<string, Game>> {
	const rows = await NovusWaveModel.find(
		{ sessionId: { $in: runs.map((run) => run.sessionId) } },
		{ ...WAVE_FIELDS, success: 1 }
	)
		// A wave won twice in a game counts as it was won last.
		.sort({ playedAt: 1 })
		.lean<(WaveRow & { success?: boolean })[]>();
	const games = new Map<string, Game>();
	for (const row of rows) {
		const id = String(row.sessionId);
		const game = games.get(id) ?? { lost: new Set(), won: new Map() };
		games.set(id, game);
		if (row.success) {
			game.won.set(row.wave, runWave(row));
		} else {
			// A row per player, saved with the same moment.
			game.lost.add(`${row.wave}:${row.playedAt.getTime()}`);
		}
	}
	return games;
}

interface BestWave extends MissionRunWave {
	completedAt: Date;
	players: { steamId: string }[];
	teamSize: number;
}

/** The best ranked time of each wave, with the players who won it. */
async function readBestWaves(choice: Choice): Promise<BestWave[]> {
	const bests = await NovusWaveModel.aggregate<{
		_id: number;
		playedAt: Date;
		sessionId: Id;
	}>([
		{
			$match: {
				...rowsOf(choice),
				success: true,
				...(choice.span ? { playedAt: choice.span } : {}),
			},
		},
		{ $sort: { time: 1, playedAt: 1, _id: 1 } },
		{
			$group: {
				_id: "$wave",
				playedAt: { $first: "$playedAt" },
				sessionId: { $first: "$sessionId" },
			},
		},
		{ $sort: { _id: 1 } },
		{ $limit: MAX_WAVES },
	]);
	if (bests.length === 0) {
		return [];
	}
	const rows = await NovusWaveModel.find(
		{
			$or: bests.map(({ _id, playedAt, sessionId }) => ({
				playedAt,
				sessionId,
				success: true,
				wave: _id,
			})),
		},
		WAVE_FIELDS
	).lean<WaveRow[]>();
	return bests.flatMap(({ _id }) => {
		const team = rows.filter((row) => row.wave === _id);
		const [first] = team;
		if (!first) {
			return [];
		}
		return [
			{
				...runWave(first),
				completedAt: first.playedAt,
				players: team
					.map(({ steamId }) => ({ steamId }))
					.sort((a, b) => a.steamId.localeCompare(b.steamId)),
				teamSize:
					typeof first.teamSize === "number" ? first.teamSize : team.length,
			},
		];
	});
}

/* ---------------------------------- board --------------------------------- */

/** One card per player, shared by all their runs and waves. */
async function playerCards(
	steamIds: ReadonlySet<string>
): Promise<Map<string, PlayerRef>> {
	const profiles = await ProfileModel.find({ steamId: { $in: [...steamIds] } })
		.select(PLAYER_PROJECTION)
		.lean<ProfileLean[]>();
	const cards = profiles.map((profile) => ({
		player: playerRef(profile),
		profile,
	}));
	await addNameTags(cards);
	return new Map(cards.map(({ player }) => [player.steamId, player]));
}

/** The runs and the best waves of a choice, with their player cards. */
async function readBoard(
	choice: Choice,
	decorate: (players: PlayerRef[]) => Promise<unknown>
): Promise<{
	items: MissionTimeRow[];
	older: MissionOlderRun[];
	waves: MissionWaveBest[];
}> {
	if (choice.savedAs.length === 0) {
		return { items: [], older: [], waves: [] };
	}
	const [runs, older, waves] = await Promise.all([
		readRuns(choice),
		readOlder(choice),
		readBestWaves(choice),
	]);
	const everyone = [...runs, ...older, ...waves].flatMap((run) =>
		run.players.map((player) => player.steamId)
	);
	const [cards, games] = await Promise.all([
		playerCards(new Set(everyone)),
		wavesOf(runs),
	]);
	await decorate([...cards.values()]);
	const withCards = <T extends { steamId: string }>(players: readonly T[]) =>
		players.map((player) => ({
			...player,
			player: cards.get(player.steamId) ?? null,
		}));
	return {
		items: runs.map(({ completedAt, players, sessionId, ...run }, index) => {
			const game = games.get(String(sessionId));
			return {
				...run,
				completedAt: completedAt.toISOString(),
				lostTries: game?.lost.size ?? 0,
				players: withCards(players),
				rank: index + 1,
				waveTimes: [...(game?.won.values() ?? [])].sort(
					(a, b) => a.wave - b.wave
				),
			};
		}),
		older: older.map(({ completedAt, players, seconds, teamSize }) => ({
			completedAt: completedAt.toISOString(),
			players: withCards(players),
			seconds,
			teamSize,
		})),
		waves: waves.map((wave) => ({
			...wave,
			completedAt: wave.completedAt.toISOString(),
			players: withCards(wave.players),
		})),
	};
}

/**
 * The records of a mission (404 for one nobody knows). x1000 runs and runs
 * with the extended upgrades show when they are asked for, or when the mission
 * has only their times. `decorate` adds the name tags and marks of the route
 * once per cached board.
 */
export async function missionTimesBoard(
	wanted: {
		extended?: boolean;
		mission: string;
		season?: number;
		team?: number;
		x1000?: boolean;
	},
	decorate: (players: PlayerRef[]) => Promise<unknown>
): Promise<MissionTimesBoard> {
	const id = missionNow(wanted.mission).toLowerCase();
	const [records, allPlayed, seasons] = await Promise.all([
		missionRecords(),
		playedMissions(),
		listSeasons(),
	]);
	const mission = records.get(id);
	const season = seasons.find((s) => s.number === wanted.season);
	if (!mission) {
		throw notFound("No such mission");
	}
	if (wanted.season !== undefined && !season) {
		throw notFound("No such season");
	}
	const played = allPlayed.get(id);
	const team = wanted.team ?? null;
	const { best, extended, x1000 } =
		wanted.x1000 === undefined && wanted.extended === undefined
			? openingGroup(mission)
			: missionTimeGroup(wanted.x1000, wanted.extended);
	const board = await cached(
		`mission-times:board:${id}:${best}:${team}:${season?.number ?? "all"}`,
		BOARD_CACHE_MS,
		() =>
			readBoard(
				{
					extended,
					savedAs: played?.savedAs ?? [],
					span: season ? { $gte: season.startsAt, $lt: season.endsAt } : null,
					team,
					x1000,
				},
				decorate
			)
	);
	return {
		...board,
		extended,
		mission,
		missions: missionsOfMap(records, mission.map),
		season: season?.number ?? null,
		seasons: seasons.map(({ name, number }) => ({ name, number })),
		team,
		teams: played?.teams[best] ?? [],
		x1000,
	};
}

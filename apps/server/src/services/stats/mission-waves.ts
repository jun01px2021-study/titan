// The waves of the MvM records (#1443): those of each run on a mission's board,
// and the best ranked time of each wave. The board: ./mission-times.
import type { MissionRunWave } from "@hype/contracts/mission-times";
import { type mongoose, NovusWaveModel } from "@hype/db";
import { MVM_MAX_WAVES } from "@hype/game-contract";

import { type Choice, rowsOf } from "./mission-records";

type Id = mongoose.Types.ObjectId;

/** A wave row's fields that are read. */
interface WaveRow {
	/** They were AFK: it is no record of theirs (#1985). */
	afk?: boolean;
	exact?: boolean;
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
	afk: 1,
	exact: 1,
	playedAt: 1,
	sessionId: 1,
	stars: 1,
	steamId: 1,
	teamSize: 1,
	time: 1,
	wave: 1,
} as const;

const runWave = ({ exact, stars, time, wave }: WaveRow): MissionRunWave => ({
	seconds: time,
	wave,
	...(exact ? { exact } : {}),
	...(typeof stars === "number" ? { stars } : {}),
});

/** The waves played in a run's game. */
interface Game {
	/** Each lost try once: its wave and when it ended. */
	lost: Set<string>;
	won: Map<number, MissionRunWave>;
}

/** The waves of each run, by its game. */
export async function wavesOf(
	runs: readonly { sessionId: Id }[]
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
export async function readBestWaves(choice: Choice): Promise<BestWave[]> {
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
		{ $limit: MVM_MAX_WAVES },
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
					.filter(({ afk }) => !afk)
					.map(({ steamId }) => ({ steamId }))
					.sort((a, b) => a.steamId.localeCompare(b.steamId)),
				teamSize:
					typeof first.teamSize === "number" ? first.teamSize : team.length,
			},
		];
	});
}

// The boards of the MvM missions as the site shows them (#1980): ranked runs of
// one mission, team size, x1000 setting and upgrade list, the fastest first. For
// what is given by board and not by run: the "Record Holder" title and the
// places of the week.
import { NovusMissionCompletionModel } from "@hype/db";
import { MVM_RATING } from "@hype/game-contract";

import { missionId, RANKED, type SavedAs } from "../../stats/mission-records";
import type { ObjectId } from "../core/types";

/** A run on a board. */
export interface RankedRun {
	/** The players who were in enough of its waves and not AFK (#1985). */
	played: string[];
	sessionId: ObjectId;
	team: string[];
	time: number;
}

export interface Board extends SavedAs {
	runs: RankedRun[];
}

interface RunRow extends SavedAs {
	_id: ObjectId;
	extended: boolean;
	rows: { afk?: boolean; steamId: string; wavesPlayed?: number | null }[];
	teamSize: number;
	time: number;
	waves?: number | null;
	x1000: boolean;
}

/** Older runs do not say how many waves a player was in. */
const enough = (played: number | null | undefined, waves: number) =>
	(played ?? waves) >= waves * MVM_RATING.minWaveShare;

/** Every board by its key, or the boards of the runs finished in `span` only. */
export async function rankedBoards(
	span: { end: Date; start: Date } | null = null
): Promise<Map<string, Board>> {
	const runs = await NovusMissionCompletionModel.aggregate<RunRow>([
		{
			$match: {
				...RANKED,
				...(span ? { completedAt: { $gte: span.start, $lt: span.end } } : {}),
			},
		},
		{
			$group: {
				_id: "$sessionId",
				at: { $min: "$completedAt" },
				extended: { $first: { $eq: ["$extendedUpgrades", true] } },
				map: { $first: "$map" },
				popfile: { $first: "$popfile" },
				rows: {
					$push: {
						afk: "$afk",
						steamId: "$steamId",
						wavesPlayed: "$wavesPlayed",
					},
				},
				teamSize: { $first: "$teamSize" },
				time: { $min: "$time" },
				waves: { $first: "$waves" },
				x1000: { $first: "$x1000" },
			},
		},
		// Of two runs with one time the first one is ahead.
		{ $sort: { time: 1, at: 1 } },
	]);
	const boards = new Map<string, Board>();
	for (const { _id, rows, time, waves, ...field } of runs) {
		const { map, popfile } = field;
		const key = [
			missionId(field),
			field.teamSize,
			field.x1000 ? "x1000" : "normal",
			field.extended ? "extended" : "stock",
		].join(":");
		const board = boards.get(key) ?? { map, popfile, runs: [] };
		board.runs.push({
			played: rows
				.filter(
					({ afk, wavesPlayed }) => !afk && enough(wavesPlayed, waves ?? 0)
				)
				.map(({ steamId }) => steamId),
			sessionId: _id,
			team: [...new Set(rows.map(({ steamId }) => steamId))].sort(),
			time,
		});
		boards.set(key, board);
	}
	return boards;
}

/**
 * The players with the best time of a board. A time nobody else has tried to
 * beat is no record: somebody outside its team must have a slower one.
 */
export function holdersOf({ runs }: Board): string[] {
	const [best] = runs;
	const beaten = runs.some(
		({ team, time }) =>
			best &&
			time > best.time &&
			team.some((steamId) => !best.team.includes(steamId))
	);
	return best && beaten ? best.played : [];
}

export interface Placed {
	place: number;
	run: RankedRun;
	steamId: string;
}

/** Each player's best place on a board. A team has one place, its best. */
export function placesOf({ runs }: Board): Placed[] {
	const teams = new Set<string>();
	const placed = new Map<string, Placed>();
	for (const run of runs) {
		teams.add(run.team.join());
		for (const steamId of run.played) {
			if (!placed.has(steamId)) {
				placed.set(steamId, { place: teams.size, run, steamId });
			}
		}
	}
	return [...placed.values()];
}

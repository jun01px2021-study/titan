// The Sleigh Run leaderboards: each player's best run on today's route and of
// a whole December, of this year or an earlier one, and the champion of every
// December that is over. Rows carry the same public player card as every other
// board (stats/player-ref) and nothing more.
import {
	SLEIGH_BOARD_SIZE,
	type SleighBoard,
	type SleighBoardRow,
	type SleighChampion,
	type SleighLeaderboard,
} from "@hype/contracts/sleigh";
import {
	sleighDay,
	sleighSeason,
	sleighYears,
} from "@hype/contracts/sleigh-season";
import { mongoose, SleighBestModel } from "@hype/db";

import { playerRef, profilesByUserIds } from "../stats/player-ref";

type ObjectId = mongoose.Types.ObjectId;

/** The `day` of the board of a whole December. */
export const SEASON = 0;

interface BestLean {
	_id: ObjectId;
	delivered: number;
	reachedAt: Date;
	score: number;
	userId: ObjectId;
	year: number;
}

const BEST_FIELDS = {
	delivered: 1,
	reachedAt: 1,
	score: 1,
	userId: 1,
	year: 1,
} as const;
const BEST_FIRST = { score: -1, reachedAt: 1, _id: 1 } as const;

const ownRow = (year: number, day: number, userId: string) =>
	SleighBestModel.findOne({
		day,
		userId: new mongoose.Types.ObjectId(userId),
		year,
	})
		.select(BEST_FIELDS)
		.lean<BestLean>();

/** Rows ahead of `best`: a higher score, then the earlier run. */
async function rankOf(day: number, best: BestLean): Promise<number> {
	const { _id, reachedAt, score, year } = best;
	const ahead = await SleighBestModel.countDocuments({
		$or: [
			{ score: { $gt: score } },
			{ reachedAt: { $lt: reachedAt }, score },
			{ _id: { $lt: _id }, reachedAt, score },
		],
		day,
		year,
	});
	return ahead + 1;
}

/** A player's place on one board, null without a run on it. */
export async function placeOf(
	year: number,
	day: number,
	userId: string
): Promise<number | null> {
	const best = await ownRow(year, day, userId);
	return best ? await rankOf(day, best) : null;
}

async function playersOf(bests: readonly BestLean[]) {
	const ids = [...new Set(bests.map((best) => best.userId.toHexString()))];
	const profiles = await profilesByUserIds(ids);
	return new Map(profiles.map((p) => [p.userId.toHexString(), playerRef(p)]));
}

async function board(
	year: number,
	day: number,
	viewerId: string | null
): Promise<SleighBoard> {
	const [top, mine] = await Promise.all([
		SleighBestModel.find({ day, year })
			.sort(BEST_FIRST)
			.limit(SLEIGH_BOARD_SIZE)
			.select(BEST_FIELDS)
			.lean<BestLean[]>(),
		viewerId ? ownRow(year, day, viewerId) : null,
	]);
	const players = await playersOf([...top, ...(mine ? [mine] : [])]);
	const rowOf = (best: BestLean, rank: number): SleighBoardRow | null => {
		const player = players.get(best.userId.toHexString());
		return player
			? { delivered: best.delivered, player, rank, score: best.score }
			: null;
	};
	const rows = top
		.map((best, i) => rowOf(best, i + 1))
		.filter((row): row is SleighBoardRow => row !== null);
	let me: SleighBoardRow | null = null;
	if (mine) {
		const place = top.findIndex((best) => best._id.equals(mine._id));
		me = rowOf(mine, place >= 0 ? place + 1 : await rankOf(day, mine));
	}
	return { me, rows };
}

/** A player's best score on one board, null without a run on it. */
export async function bestOf(
	year: number,
	day: number,
	userId: string
): Promise<number | null> {
	return (await ownRow(year, day, userId))?.score ?? null;
}

/** Who leads one board. */
export async function leaderOf(year: number, day: number) {
	const best = await SleighBestModel.findOne({ day, year })
		.sort(BEST_FIRST)
		.select(BEST_FIELDS)
		.lean<BestLean>();
	if (!best) {
		return null;
	}
	const userId = best.userId.toHexString();
	const player = (await playersOf([best])).get(userId);
	return player ? { player, score: best.score, userId } : null;
}

/** The best run of every December in `years` that has one. */
async function championsOf(
	years: readonly number[]
): Promise<SleighChampion[]> {
	const found = await Promise.all(
		years.map((year) =>
			SleighBestModel.findOne({ day: SEASON, year })
				.sort(BEST_FIRST)
				.select(BEST_FIELDS)
				.lean<BestLean>()
		)
	);
	const bests = found.filter((best): best is BestLean => best !== null);
	const players = await playersOf(bests);
	return bests.flatMap(({ score, userId, year }) => {
		const player = players.get(userId.toHexString());
		return player ? [{ player, score, year }] : [];
	});
}

/**
 * The boards of this December, or of the last one while the game is closed.
 * `year` asks for an earlier one; a year without a season is answered with the
 * latest.
 */
export async function sleighLeaderboard(
	viewerId: string | null,
	{ now = new Date(), year: asked }: { now?: Date; year?: number } = {}
): Promise<SleighLeaderboard> {
	const season = sleighSeason(now);
	const years = sleighYears(now);
	const year =
		asked !== undefined && years.includes(asked) ? asked : season.year;
	const day = sleighDay(now);
	const live = season.open && year === season.year;
	const [bests, today, champions] = await Promise.all([
		board(year, SEASON, viewerId),
		live ? board(year, day, viewerId) : null,
		// A December that is still on has no champion yet.
		championsOf(season.open ? years.slice(1) : years),
	]);
	return {
		champions,
		closesAt: season.closesAt.toISOString(),
		day,
		open: season.open,
		opensAt: season.opensAt.toISOString(),
		season: bests,
		today,
		year,
		years,
	};
}

// The Farm defence leaderboard: each player's best run on today's challenge and
// of all time. Rows carry the same public player card as every other board
// (stats/player-ref) and nothing more.
import {
	DEFENCE_BOARD_SIZE,
	type DefenceBoard,
	type DefenceBoardRow,
	type DefenceLeaderboard,
} from "@hype/contracts/farm-defence";
import { defenceDay } from "@hype/contracts/farm-defence-rules";
import { FarmDefenceBestModel } from "@hype/db";

import { playerRef, profilesByUserIds } from "../stats/player-ref";
import { ALL_TIME } from "./defence-runs";
import { type ObjectId, toObjectId } from "./plot";

interface BestLean {
	_id: ObjectId;
	destroyed: number;
	reachedAt: Date;
	userId: ObjectId;
	waves: number;
}

const BEST_FIELDS = {
	destroyed: 1,
	reachedAt: 1,
	userId: 1,
	waves: 1,
} as const;

/** Rows ahead of `best`: more waves, then more robots, then the earlier run. */
async function rankOf(day: number, best: BestLean): Promise<number> {
	const { _id, destroyed, reachedAt, waves } = best;
	const ahead = await FarmDefenceBestModel.countDocuments({
		$or: [
			{ waves: { $gt: waves } },
			{ destroyed: { $gt: destroyed }, waves },
			{ destroyed, reachedAt: { $lt: reachedAt }, waves },
			{ _id: { $lt: _id }, destroyed, reachedAt, waves },
		],
		day,
	});
	return ahead + 1;
}

async function board(
	day: number,
	viewerId: string | null
): Promise<DefenceBoard> {
	const [top, mine] = await Promise.all([
		FarmDefenceBestModel.find({ day })
			.sort({ waves: -1, destroyed: -1, reachedAt: 1, _id: 1 })
			.limit(DEFENCE_BOARD_SIZE)
			.select(BEST_FIELDS)
			.lean<BestLean[]>(),
		viewerId
			? FarmDefenceBestModel.findOne({ day, userId: toObjectId(viewerId) })
					.select(BEST_FIELDS)
					.lean<BestLean>()
			: null,
	]);
	const ids = [...top, ...(mine ? [mine] : [])].map((b) =>
		b.userId.toHexString()
	);
	const profiles = new Map(
		(await profilesByUserIds([...new Set(ids)])).map((p) => [
			p.userId.toHexString(),
			p,
		])
	);
	const rowOf = (best: BestLean, rank: number): DefenceBoardRow | null => {
		const profile = profiles.get(best.userId.toHexString());
		return profile
			? {
					destroyed: best.destroyed,
					player: playerRef(profile),
					rank,
					waves: best.waves,
				}
			: null;
	};
	const rows = top
		.map((best, i) => rowOf(best, i + 1))
		.filter((row): row is DefenceBoardRow => row !== null);
	let me: DefenceBoardRow | null = null;
	if (mine) {
		const place = top.findIndex((b) => b._id.equals(mine._id));
		me = rowOf(mine, place >= 0 ? place + 1 : await rankOf(day, mine));
	}
	return { me, rows };
}

export async function defenceLeaderboard(
	viewerId: string | null,
	now: Date = new Date()
): Promise<DefenceLeaderboard> {
	const day = defenceDay(now);
	const [today, allTime] = await Promise.all([
		board(day, viewerId),
		board(ALL_TIME, viewerId),
	]);
	return { allTime, day, today };
}

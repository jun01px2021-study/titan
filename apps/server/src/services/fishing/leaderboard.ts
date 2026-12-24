// The weekly board of The Old Pond: the heaviest catch of each player this UTC
// week. Rows carry the same public player card as every other board
// (stats/player-ref) and nothing more.
import { farmWeek, farmWeekResetsAt } from "@hype/contracts/farm-catalog";
import type { FishingBoard, FishingBoardRow } from "@hype/contracts/fishing";
import type { FishingCatchId } from "@hype/contracts/fishing-catches";
import { FISHING_RULES } from "@hype/contracts/fishing-rules";
import { FishingBestModel, type mongoose } from "@hype/db";

import { toObjectId } from "../farm/plot";
import { playerRef, profilesByUserIds } from "../stats/player-ref";
import type { BasketItem, FishingCtx } from "./store";

interface BestLean {
	_id: mongoose.Types.ObjectId;
	catchId: FishingCatchId;
	grams: number;
	reachedAt: Date;
	userId: mongoose.Types.ObjectId;
}

/** Writes a landed catch on the week's board when it is the player's heaviest. */
export async function noteBest(
	{ now, session, userId }: FishingCtx,
	{ catchId, grams }: BasketItem
): Promise<void> {
	const week = farmWeek(now);
	const best = await FishingBestModel.findOne(
		{ userId, week },
		{ grams: 1 },
		{ session }
	).lean<{ grams: number }>();
	if (best && best.grams >= grams) {
		return;
	}
	await FishingBestModel.updateOne(
		{ userId, week },
		{ $set: { catchId, grams, reachedAt: now } },
		{ session, upsert: true }
	);
}

/** Rows ahead of `best`: a heavier catch, or the same weight sooner. */
async function rankOf(week: string, best: BestLean): Promise<number> {
	const { _id, grams, reachedAt } = best;
	const ahead = await FishingBestModel.countDocuments({
		$or: [
			{ grams: { $gt: grams } },
			{ grams, reachedAt: { $lt: reachedAt } },
			{ _id: { $lt: _id }, grams, reachedAt },
		],
		week,
	});
	return ahead + 1;
}

export async function fishingBoard(
	viewerId: string,
	now: Date = new Date()
): Promise<FishingBoard> {
	const week = farmWeek(now);
	const [top, mine] = await Promise.all([
		FishingBestModel.find({ week })
			.sort({ grams: -1, reachedAt: 1, _id: 1 })
			.limit(FISHING_RULES.boardSize)
			.lean<BestLean[]>(),
		FishingBestModel.findOne({
			userId: toObjectId(viewerId),
			week,
		}).lean<BestLean>(),
	]);
	const ids = [...top, ...(mine ? [mine] : [])].map(({ userId }) =>
		userId.toHexString()
	);
	const profiles = new Map(
		(await profilesByUserIds([...new Set(ids)])).map((p) => [
			p.userId.toHexString(),
			p,
		])
	);
	const rowOf = (best: BestLean, rank: number): FishingBoardRow | null => {
		const profile = profiles.get(best.userId.toHexString());
		return profile
			? {
					catchId: best.catchId,
					grams: best.grams,
					player: playerRef(profile),
					rank,
				}
			: null;
	};
	const rows = top
		.map((best, i) => rowOf(best, i + 1))
		.filter((row): row is FishingBoardRow => row !== null);
	let me: FishingBoardRow | null = null;
	if (mine) {
		const at = top.findIndex(({ _id }) => _id.equals(mine._id));
		me = rowOf(mine, at >= 0 ? at + 1 : await rankOf(week, mine));
	}
	return { me, resetsAt: farmWeekResetsAt(now).toISOString(), rows };
}

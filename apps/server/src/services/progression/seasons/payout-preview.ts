// The top 100 payout of a running season as it would run if the season froze
// now (#753): the places are ranked like ./freeze.ts (season XP above 0, ties
// share a place, accounts left out of the seasons have none) and checked like
// ./rewards.ts (banned and deleted accounts skipped, every chest the payout
// needs is in the store). It only reads, so staff can test the payout on the
// real season data before the end date from the admin page.
import {
	SEASON_REWARD_TOP,
	type SeasonPayoutSkip,
	seasonRewardTier,
} from "@hype/contracts/season-rewards";
import { type mongoose, SeasonPlayerModel } from "@hype/db";

import { seasonExcludedIds, withoutExcluded } from "./excluded";
import { Ranker } from "./freeze";
import { chestItems, type Place, skipsOf } from "./rewards";

export interface PreviewPlace extends Place {
	skip: SeasonPayoutSkip | null;
}

export interface PayoutPreview {
	/** False when a chest the payout pays is missing from the store (the payout would fail and retry). */
	chestsReady: boolean;
	places: PreviewPlace[];
}

interface PlayerRow {
	steamId: string;
	userId: mongoose.Types.ObjectId;
	xp: number;
}

/** Rows read per batch; ties at place 100 can add a few past it. */
const BATCH = 200;

export async function seasonPayoutPreview(
	season: number,
	now = new Date()
): Promise<PayoutPreview> {
	const excluded = await seasonExcludedIds({ fresh: true });
	const docs = SeasonPlayerModel.find(
		{ season, xp: { $gt: 0 }, ...withoutExcluded(excluded) },
		{ _id: 0, steamId: 1, userId: 1, xp: 1 }
	)
		.sort([
			["xp", -1],
			["_id", 1],
		])
		.lean()
		.cursor({ batchSize: BATCH });
	const ranker = new Ranker();
	const places: Place[] = [];
	for await (const raw of docs) {
		const doc = raw as unknown as PlayerRow;
		const rank = ranker.next(doc.xp);
		if (rank > SEASON_REWARD_TOP) {
			break;
		}
		places.push({ rank, steamId: doc.steamId, userId: doc.userId });
	}
	const skips = await skipsOf(places, now);
	const paid = places.filter(
		(p) => !skips.has(String(p.userId)) && seasonRewardTier(p.rank)
	);
	const chestsReady = await chestItems(paid).then(
		() => true,
		() => false
	);
	return {
		chestsReady,
		places: places.map((p) => ({
			...p,
			skip: skips.get(String(p.userId)) ?? null,
		})),
	};
}

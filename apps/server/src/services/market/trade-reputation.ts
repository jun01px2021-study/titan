// Reading trade reputation (#1695): the score and the number of trades of
// players, and a player's latest ratings. The score is public for everyone;
// the ratings are hidden with a private inventory, like the trades
// (../social/profile-trades.ts).
import type {
	PlayerReputation,
	Reputations,
	TradeRating,
	TradeReputation,
} from "@hype/contracts/trade-reputation";
import {
	type TradeRatingValue,
	tradeScore,
} from "@hype/contracts/trade-reputation-limits";
import { ProfileModel, TradeOfferModel, TradeRatingModel } from "@hype/db";
import { cursorFilter, cursorPage } from "@hype/db/lib/pagination";

import { canViewTrades } from "../social/profile-trades";
import { isModerator, type Viewer } from "../social/viewer";
import {
	loadUserSummaries,
	MarketError,
	type ObjectId,
	type Session,
	unknownUser,
} from "./common";

/** Ratings a page of the list holds. */
const PAGE = 10;

const none = (): TradeReputation => ({
	negative: 0,
	neutral: 0,
	positive: 0,
	score: 0,
	trades: 0,
});

interface RatingSum {
	_id: { ratedId: ObjectId; value: TradeRatingValue };
	count: number;
	points: number;
}

const ratingSums = (userIds: ObjectId[], session?: Session) =>
	TradeRatingModel.aggregate<RatingSum>([
		{ $match: { counted: true, ratedId: { $in: userIds } } },
		{
			$group: {
				_id: { ratedId: "$ratedId", value: "$value" },
				count: { $sum: 1 },
				points: { $sum: "$points" },
			},
		},
	]).session(session ?? null);

/** Finished trades by player, counted on one side of the offers. */
const finishedTrades = (side: "partnerId" | "senderId", userIds: ObjectId[]) =>
	TradeOfferModel.aggregate<{ _id: ObjectId; count: number }>([
		{
			$match: {
				[side]: { $in: userIds },
				gift: { $ne: true },
				status: "accepted",
			},
		},
		{ $group: { _id: `$${side}`, count: { $sum: 1 } } },
	]);

/** The reputation of each player by user id, with a zero one for the rest. */
async function reputationsOf(
	userIds: ObjectId[]
): Promise<Map<string, TradeReputation>> {
	const out = new Map(userIds.map((id) => [String(id), none()]));
	const [sums, sent, received] = await Promise.all([
		ratingSums(userIds),
		finishedTrades("senderId", userIds),
		finishedTrades("partnerId", userIds),
	]);
	const points = new Map<string, number>();
	for (const sum of sums) {
		const id = String(sum._id.ratedId);
		const row = out.get(id);
		if (row) {
			row[sum._id.value] = sum.count;
			points.set(id, (points.get(id) ?? 0) + sum.points);
		}
	}
	for (const { _id, count } of [...sent, ...received]) {
		const row = out.get(String(_id));
		if (row) {
			row.trades += count;
		}
	}
	for (const [id, sum] of points) {
		const row = out.get(id);
		if (row) {
			row.score = tradeScore(sum);
		}
	}
	return out;
}

/** GET /api/market/reputation?players=: the scores a page shows, in one read. */
export async function readReputations(
	steamIds: readonly string[]
): Promise<Reputations> {
	if (steamIds.length === 0) {
		return { players: {} };
	}
	const profiles = await ProfileModel.find(
		{ steamId: { $in: [...steamIds] } },
		{ _id: 0, steamId: 1, userId: 1 }
	).lean<{ steamId: string; userId: ObjectId }[]>();
	const byUser = await reputationsOf(profiles.map((p) => p.userId));
	return {
		players: Object.fromEntries(
			profiles.map((p) => [p.steamId, byUser.get(String(p.userId)) ?? none()])
		),
	};
}

interface RatingRow {
	_id: ObjectId;
	comment?: string;
	counted: boolean;
	createdAt: Date;
	raterId: ObjectId;
	value: TradeRatingValue;
}

async function ratingPage(
	userId: ObjectId,
	cursor: string | undefined
): Promise<{ items: TradeRating[]; nextCursor: string | null }> {
	const rows = await TradeRatingModel.find({
		$and: [
			{ ratedId: userId, removedAt: null },
			cursorFilter(cursor, "createdAt", -1),
		],
	})
		.sort({ createdAt: -1, _id: -1 })
		.limit(PAGE + 1)
		.lean<RatingRow[]>();
	const page = cursorPage(rows, PAGE, (row) => ({
		id: row._id,
		v: row.createdAt,
	}));
	const raters = await loadUserSummaries(page.items.map((r) => r.raterId));
	return {
		items: page.items.map((row) => {
			const rater = raters.get(String(row.raterId)) ?? unknownUser(row.raterId);
			return {
				comment: row.comment ?? "",
				counted: row.counted,
				createdAt: row.createdAt.toISOString(),
				id: String(row._id),
				rater: {
					avatar: rater.avatar,
					name: rater.name,
					steamId: rater.steamId,
				},
				value: row.value,
			};
		}),
		nextCursor: page.nextCursor,
	};
}

/** GET /api/market/reputation/:steamId: the score and the latest ratings. */
export async function playerReputation(
	steamId: string,
	viewer: Viewer | null,
	cursor?: string
): Promise<PlayerReputation> {
	const profile = await ProfileModel.findOne(
		{ steamId },
		{ "settings.privateInventory": 1, userId: 1 }
	).lean<{
		settings?: { privateInventory?: boolean | null } | null;
		userId: ObjectId;
	}>();
	if (!profile) {
		throw new MarketError(404, "NOT_FOUND", "Player not found.");
	}
	const { userId } = profile;
	const visible = canViewTrades(profile, viewer);
	const own = viewer?.id === String(userId);
	const [byUser, page] = await Promise.all([
		reputationsOf([userId]),
		visible ? ratingPage(userId, cursor) : { items: [], nextCursor: null },
	]);
	return {
		...page,
		canRemove: isModerator(viewer) && !own,
		canReport: own,
		private: !visible,
		reputation: byUser.get(String(userId)) ?? none(),
	};
}

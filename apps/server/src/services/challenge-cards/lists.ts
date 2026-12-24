// The lists of the in-game card browser (#111): trending, top rated, my
// challenges, completed and search. A list is at most CARD_LIMITS.page cards;
// the SourceMod menu turns them into pages.
import { CARD_LIMITS as L } from "@hype/contracts/challenge-cards";
import { playerContractLawLabel } from "@hype/contracts/player-contracts";
import {
	ChallengeCardModel,
	ChallengeCardRatingModel,
	ChallengeCardRunModel,
} from "@hype/db";
import type {
	CARD_GAME_TABS,
	CardGameItem,
	CardGameList,
} from "@hype/game-contract";

import {
	escapeText,
	orWhenSlow,
	SEARCH_MAX_TIME_MS,
	withSearchSlot,
} from "../core/text-search";
import { cached } from "../stats/cache";
import { type CardRow, type Id, searchWords } from "./cards";
import type { RunRow } from "./play";

export type CardTab = (typeof CARD_GAME_TABS)[number];

const TTL_MS = 60_000;
const DAY_MS = 86_400_000;

const newestOpen = () =>
	ChallengeCardModel.find({ status: "open" })
		.sort({ createdAt: -1 })
		.limit(L.page)
		.lean<CardRow[]>();

/** Cards in the order of `ids`; those staff removed are left out. */
async function inOrder(ids: readonly Id[], openOnly = false) {
	if (ids.length === 0) {
		return [];
	}
	const rows = await ChallengeCardModel.find({
		_id: { $in: ids },
		status: openOnly ? "open" : { $ne: "removed" },
	}).lean<CardRow[]>();
	const byId = new Map(rows.map((row) => [String(row._id), row]));
	return ids.flatMap((id) => byId.get(String(id)) ?? []);
}

const unique = (rows: readonly CardRow[]): CardRow[] => [
	...new Map(rows.map((row) => [String(row._id), row])).values(),
];

/** Most first starts in the last days; the newest cards fill up the list. */
async function trendingIds(): Promise<Id[]> {
	const since = new Date(Date.now() - L.trendingDays * DAY_MS);
	const played = await ChallengeCardRunModel.aggregate<{ _id: Id }>([
		{ $match: { startedAt: { $gte: since } } },
		{ $group: { _id: "$cardId", starts: { $sum: 1 } } },
		{ $sort: { starts: -1, _id: -1 } },
		{ $limit: L.page * 4 },
	]);
	const [open, newest] = await Promise.all([
		inOrder(
			played.map((row) => row._id),
			true
		),
		newestOpen(),
	]);
	return unique([...open, ...newest])
		.slice(0, L.page)
		.map((row) => row._id);
}

/** The player's own cards first, then those they began and did not finish. */
async function mine(userId: Id): Promise<CardRow[]> {
	const [own, runs] = await Promise.all([
		ChallengeCardModel.find({ authorId: userId, status: "open" })
			.sort({ createdAt: -1 })
			.lean<CardRow[]>(),
		ChallengeCardRunModel.find({
			status: { $in: ["active", "stopped"] },
			userId,
		})
			.sort({ startedAt: -1 })
			.limit(L.page)
			.lean<RunRow[]>(),
	]);
	const begun = await inOrder(runs.map((run) => run.cardId));
	return unique([...own, ...begun]).slice(0, L.page);
}

async function completed(userId: Id): Promise<CardRow[]> {
	const runs = await ChallengeCardRunModel.find({ status: "completed", userId })
		.sort({ completedAt: -1 })
		.limit(L.page)
		.lean<RunRow[]>();
	return await inOrder(runs.map((run) => run.cardId));
}

/** Every word typed must begin a word of the card's name or objective. */
async function search(q: string): Promise<CardRow[]> {
	const words = searchWords(q);
	if (words.length === 0) {
		return [];
	}
	return await withSearchSlot(() =>
		orWhenSlow(
			() =>
				ChallengeCardModel.find({
					$and: words.map((word) => ({
						search: { $regex: `^${escapeText(word)}` },
					})),
					status: "open",
				})
					.sort({ ratingScore: -1, _id: -1 })
					.limit(L.page)
					.maxTimeMS(SEARCH_MAX_TIME_MS)
					.lean<CardRow[]>(),
			() => []
		)
	);
}

async function rowsOf(userId: Id, tab: CardTab, q: string): Promise<CardRow[]> {
	switch (tab) {
		case "completed":
			return await completed(userId);
		case "mine":
			return await mine(userId);
		case "search":
			return await search(q);
		case "top":
			return await ChallengeCardModel.find({
				ratingCount: { $gt: 0 },
				status: "open",
			})
				.sort({ ratingScore: -1, _id: -1 })
				.limit(L.page)
				.lean<CardRow[]>();
		default:
			return await inOrder(
				await cached("challenge-cards:trending", TTL_MS, trendingIds),
				true
			);
	}
}

/** `GET /players/:steamId64/challenge-cards` */
export async function cardList(
	userId: Id,
	tab: CardTab,
	q = ""
): Promise<CardGameList> {
	const cards = await rowsOf(userId, tab, q);
	const cardId = { $in: cards.map((card) => card._id) };
	const [runs, ratings] = await Promise.all([
		ChallengeCardRunModel.find({ cardId, userId }).lean<RunRow[]>(),
		ChallengeCardRatingModel.find({ cardId, userId }).lean(),
	]);
	const runOf = new Map(runs.map((run) => [String(run.cardId), run]));
	const starsOf = new Map(ratings.map((r) => [String(r.cardId), r.stars]));
	const items = cards.map((card): CardGameItem => {
		const id = String(card._id);
		const run = runOf.get(id);
		return {
			author: card.authorName || "Player",
			code: card.code,
			completions: card.completions,
			goal: card.goal,
			id,
			label: playerContractLawLabel(card.code),
			mine: card.status === "open" && String(card.authorId) === String(userId),
			name: card.name,
			plays: card.plays,
			progress: Math.floor(run?.progress ?? 0),
			ratings: card.ratingCount,
			ratingTenths:
				card.ratingCount > 0
					? Math.round((card.ratingSum * 10) / card.ratingCount)
					: 0,
			stars: starsOf.get(id) ?? 0,
			status: run?.status ?? "none",
		};
	});
	return { items };
}

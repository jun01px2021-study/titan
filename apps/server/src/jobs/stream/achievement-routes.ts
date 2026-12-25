// Achievement coins the moment they are earned (#343): every collection a coin
// counts (services/achievements/numbers.ts) has a route here, and a row that
// counts has its player looked at in the background
// (services/achievements/sync-soon.ts). Kills, levels, hours and daily
// contracts come from the game code itself: those numbers change all the time,
// a goal is crossed rarely.
//
// A new row dated long ago is from a backfill or an import: its player's coins
// are noted and nobody is told. A sign-in, a new profile and a server join are
// the first look at a player, so what they already had is noted in time.
import { MOMENT_KINDS } from "@hype/contracts/feed-settings";
import {
	CoinflipModel,
	ContractRunModel,
	ForumCommentLikeModel,
	ForumCommentModel,
	ForumReactionModel,
	ForumThreadModel,
	GamePresenceModel,
	JackpotModel,
	LotteryModel,
	PostLikeModel,
	PostModel,
	ProfileModel,
	SafeModel,
	SessionModel,
} from "@hype/db";

import {
	achievementSyncOn,
	firstLookSoon,
	markTiersSoon,
	syncTiersSoon,
} from "../../services/achievements/sync-soon";
import { CONTRACT_RUN_DONE } from "../../services/stats/contracts-done";
import { CHANGED, type PlayerSource, playersOf } from "./player-rows";
import type { StreamRoute } from "./watcher";

const DAY_MS = 86_400_000;

interface CoinSource extends PlayerSource {
	/** The row's date: what it is about happened then. */
	at: string;
}

const AUTHOR = ["authorId"];
const WINNER = ["winnerId"];

const SOURCES: readonly CoinSource[] = [
	// Contractor
	{
		at: "completedAt",
		fields: ["status"],
		model: ContractRunModel,
		operations: CHANGED,
		where: CONTRACT_RUN_DONE,
	},
	// What a player writes, replies too (the same collection). Posts the site
	// makes for them do not count.
	{
		at: "createdAt",
		model: PostModel,
		userIds: AUTHOR,
		where: { kind: { $nin: [...MOMENT_KINDS] } },
	},
	{ at: "createdAt", model: ForumThreadModel, userIds: AUTHOR },
	{ at: "createdAt", model: ForumCommentModel, userIds: AUTHOR },
	// Likes given…
	{ at: "createdAt", model: PostLikeModel },
	{ at: "createdAt", model: ForumReactionModel },
	{ at: "createdAt", model: ForumCommentLikeModel },
	// Coinflips, jackpots, safes and lotteries won
	{
		at: "endedAt",
		fields: WINNER,
		model: CoinflipModel,
		operations: CHANGED,
		userIds: WINNER,
	},
	{
		at: "endedAt",
		fields: ["ended", "winnerId"],
		model: JackpotModel,
		operations: CHANGED,
		userIds: WINNER,
		where: { ended: true },
	},
	{
		at: "endedAt",
		fields: WINNER,
		model: SafeModel,
		operations: CHANGED,
		userIds: WINNER,
	},
	{
		at: "endedAt",
		fields: WINNER,
		model: LotteryModel,
		operations: CHANGED,
		userIds: WINNER,
	},
];

/** …and likes received: the count on what was liked goes up. */
const LIKED = [
	{ count: "likeCount", model: PostModel },
	{ count: "reactionCount", model: ForumThreadModel },
	{ count: "likeCount", model: ForumCommentModel },
] as const;

/** Where the first look at a player comes from. */
const ARRIVALS: readonly PlayerSource[] = [
	{ model: ProfileModel },
	{ model: SessionModel },
	{ model: GamePresenceModel, steamIds: ["steamId"] },
];

const nameOf = (source: PlayerSource): string =>
	`achievements:${source.model.collection.collectionName}`;

const both = (
	source: PlayerSource,
	where: Record<string, unknown>
): PlayerSource => ({
	...source,
	where: { $and: [source.where ?? {}, where] },
});

function coinRoute(source: CoinSource): StreamRoute {
	return {
		collection: source.model.collection.collectionName,
		...(source.fields ? { fields: source.fields } : {}),
		name: nameOf(source),
		onChanges: async (changes) => {
			const cutoff = new Date(Date.now() - DAY_MS);
			const old = { [source.at]: { $lt: cutoff } };
			const recent = both(source, { [source.at]: { $not: { $lt: cutoff } } });
			for (const userId of await playersOf(recent, changes)) {
				syncTiersSoon(userId);
			}
			// Only a new row can be from an import. An old one that changes (a
			// contract claimed days later) has been counted before.
			const added = changes.filter((c) => c.operationType === "insert");
			for (const userId of await playersOf(both(source, old), added)) {
				markTiersSoon(userId);
			}
		},
		operations: source.operations ?? ["insert"],
	};
}

const likedRoute = ({ count, model }: (typeof LIKED)[number]): StreamRoute => ({
	collection: model.collection.collectionName,
	fields: [count],
	name: `${nameOf({ model })}.liked`,
	onChanges: async (changes) => {
		for (const userId of await playersOf({ model, userIds: AUTHOR }, changes)) {
			syncTiersSoon(userId);
		}
	},
	operations: ["update"],
});

const arrivalRoute = (source: PlayerSource): StreamRoute => ({
	collection: source.model.collection.collectionName,
	name: nameOf(source),
	onChanges: async (changes) => {
		for (const userId of await playersOf(source, changes)) {
			firstLookSoon(userId);
		}
	},
	operations: ["insert"],
});

/** The routes of the achievement coins; none while their sync is off. */
export const achievementRoutes = (): StreamRoute[] =>
	achievementSyncOn()
		? [
				...SOURCES.map(coinRoute),
				...LIKED.map(likedRoute),
				...ARRIVALS.map(arrivalRoute),
			]
		: [];

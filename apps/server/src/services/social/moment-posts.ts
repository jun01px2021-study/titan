// A player's big moments in the activity feed (issue #755). Each is written
// in the transaction of the event itself (./moment-events.ts), so nothing
// that happened before this shipped is ever posted and a failed event posts
// nothing. There is no job that looks back.
//
// Rules:
// - The player decides: a private profile never posts, a private inventory
//   never posts items, and each kind has a switch in Settings > Privacy
//   (@hype/contracts/feed-settings). Turning one off, or going private, also
//   takes down what is already in the feed.
// - Many small events make one post: the next one of the same kind by the
//   same player within MERGE_MS updates the post instead of writing another.
import {
	FEED_SWITCH,
	type FeedKind,
	type FeedSettingKey,
	type MomentKind,
} from "@hype/contracts/feed-settings";
import { DELETED, type mongoose, PostModel, ProfileModel } from "@hype/db";

import { queueGlobalLine } from "./global-lines";
import { createSystemPost, type SystemPayloads } from "./system-posts";

const HOUR_MS = 3_600_000;

/** The next event of the same kind this soon after a post joins it. */
export const MERGE_MS: Readonly<Record<MomentKind, number>> = {
	achievement: 24 * HOUR_MS,
	advent_done: 24 * HOUR_MS,
	anniversary: 24 * HOUR_MS,
	battlepass_done: 24 * HOUR_MS,
	big_purchase: 24 * HOUR_MS,
	birthday: 24 * HOUR_MS,
	bounty_head: 24 * HOUR_MS,
	card_set_done: 24 * HOUR_MS,
	climb_best: 24 * HOUR_MS,
	coinflip_win: 6 * HOUR_MS,
	collection_done: 24 * HOUR_MS,
	community_place: 24 * HOUR_MS,
	contract_done: 24 * HOUR_MS,
	flair_unlocked: 24 * HOUR_MS,
	guild_joined: 24 * HOUR_MS,
	guild_owner: 24 * HOUR_MS,
	item_crafted: 24 * HOUR_MS,
	jackpot_win: 6 * HOUR_MS,
	level_up: 24 * HOUR_MS,
	loadout_shared: 24 * HOUR_MS,
	medal_earned: 24 * HOUR_MS,
	mission_done: 24 * HOUR_MS,
	pack_done: 24 * HOUR_MS,
	playtime: 24 * HOUR_MS,
	rare_drop: 6 * HOUR_MS,
	rebirth: 24 * HOUR_MS,
	reputation: 24 * HOUR_MS,
	santa_opened: 24 * HOUR_MS,
	screenshot_shared: 24 * HOUR_MS,
	season_place: 24 * HOUR_MS,
	thread_new: 24 * HOUR_MS,
	// The titles of a day are given out together.
	title_won: 12 * HOUR_MS,
	trade_posted: 12 * HOUR_MS,
	trade_sold: 12 * HOUR_MS,
	unusual_drop: 6 * HOUR_MS,
	vote_accepted: 24 * HOUR_MS,
	weapon_kept: 6 * HOUR_MS,
	workshop_accepted: 24 * HOUR_MS,
};

/** Feed posts about a guild itself, by `refId` (they have no `guildId`). */
export const GUILD_NEWS_KINDS = [
	"guild_contract",
	"guild_founded",
	"guild_joined",
	"guild_owner",
	"guild_renamed",
] as const;

/** Kinds that show what is in a player's inventory. */
const INVENTORY_KINDS: ReadonlySet<FeedKind> = new Set<FeedKind>([
	"bounty_head",
	"card_set_done",
	"collection_done",
	"item_crafted",
	"medal_earned",
	"rare_drop",
	"santa_opened",
	"trade_posted",
	"trade_sold",
	"unusual_drop",
	"weapon_kept",
]);

type Session = mongoose.ClientSession | null | undefined;
type Id = string | mongoose.Types.ObjectId;

type FeedChoices = Partial<
	Record<FeedSettingKey | "privateInventory" | "privateProfile", boolean | null>
>;

interface Player {
	settings?: FeedChoices | null;
	steamId: string;
}

/** Whether a player lets this kind of moment into the feed. */
export function sharesMoment(
	player: Pick<Player, "settings">,
	kind: FeedKind
): boolean {
	const settings = player.settings ?? {};
	return !(
		settings.privateProfile === true ||
		(INVENTORY_KINDS.has(kind) && settings.privateInventory === true) ||
		settings[FEED_SWITCH[kind]] === false
	);
}

export const feedPlayer = (userId: Id, session?: Session) =>
	ProfileModel.findOne({ userId })
		.select("steamId settings")
		.session(session ?? null)
		.lean<Player>();

export interface MomentOptions {
	/** When it happened; now when left out. */
	now?: Date;
	refId?: string;
	refType?: string;
	/** The game server that said it in its own chat already. */
	saidOn?: mongoose.Types.ObjectId | null;
	session?: Session;
}

/**
 * Post a moment of `userId`, or fold it into their post of the same kind from
 * the last MERGE_MS. `merge` builds the payload from the post's current one.
 * The same event is the all-server chat line, for the kinds that have one.
 */
export async function shareMoment<K extends MomentKind>(
	kind: K,
	userId: Id,
	payload: SystemPayloads[K],
	merge: (previous: Partial<SystemPayloads[K]>) => SystemPayloads[K],
	{
		now = new Date(),
		refId,
		refType,
		saidOn = null,
		session = null,
	}: MomentOptions = {}
): Promise<void> {
	const player = await feedPlayer(userId, session);
	if (!(player && sharesMoment(player, kind))) {
		return;
	}
	await queueGlobalLine(kind, payload, {
		at: now,
		merge,
		saidOn,
		session,
		steamId: player.steamId,
	});
	const recent = await PostModel.findOne({
		authorId: userId,
		createdAt: { $gte: new Date(now.getTime() - MERGE_MS[kind]) },
		deleted: DELETED.visible,
		kind,
	})
		.sort({ createdAt: -1 })
		.select("payload")
		.session(session)
		.lean<{ _id: mongoose.Types.ObjectId; payload?: unknown }>();
	if (recent) {
		await PostModel.updateOne(
			{ _id: recent._id },
			{
				$set: {
					payload: merge((recent.payload ?? {}) as Partial<SystemPayloads[K]>),
					...(refId ? { refId } : {}),
					updatedAt: now,
				},
			},
			{ session: session ?? undefined }
		);
		return;
	}
	await createSystemPost(kind, payload, {
		actorId: userId,
		actorSteamId: player.steamId,
		refId,
		refType,
		session,
	});
}

/** The kinds a settings change takes out of the feed (a private profile: all). */
export function switchedOff(
	patch: Readonly<Record<string, unknown>>
): FeedKind[] {
	return (Object.keys(FEED_SWITCH) as FeedKind[]).filter(
		(kind) => !sharesMoment({ settings: patch as FeedChoices }, kind)
	);
}

/** The player turned kinds off: their posts of those kinds leave the feed. */
export async function withdrawMoments(
	userId: Id,
	kinds: readonly FeedKind[],
	now = new Date()
): Promise<void> {
	if (kinds.length === 0) {
		return;
	}
	// A wedding has no author, and an anniversary only one: they name the two.
	const wedding = kinds.includes("marriage");
	const anniversary = kinds.includes("anniversary");
	const player = wedding || anniversary ? await feedPlayer(userId) : null;
	const theirs: Record<string, unknown>[] = [
		{ authorId: userId, kind: { $in: [...kinds] } },
	];
	if (player && anniversary) {
		theirs.push({
			kind: "anniversary",
			"payload.partnerSteamId": player.steamId,
		});
	}
	if (player && wedding) {
		theirs.push(
			{ kind: "marriage", "payload.proposerSteamId": player.steamId },
			{ kind: "marriage", "payload.accepterSteamId": player.steamId }
		);
	}
	const filter: Record<string, unknown> = {
		$or: theirs,
		deleted: DELETED.visible,
	};
	await PostModel.updateMany(filter, {
		$set: {
			deleted: DELETED.author,
			deletedAt: now,
			deletedById: userId,
			deletedReason: "The player turned this kind of post off",
		},
	});
}

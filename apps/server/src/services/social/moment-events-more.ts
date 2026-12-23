// The newest moments of a player (#1739), each called by its event's own
// service like those in ./moment-events.ts and ./moment-events-site.ts:
// missions, milestones, the seasonal events, finished sets and their birthday.
// A milestone passed before this shipped is never posted.
import {
	DELETED,
	InventoryItemModel,
	type mongoose,
	PostModel,
	ProfileModel,
	TradeRatingModel,
} from "@hype/db";

import { shareThings, withdrawThing } from "./moment-events-site";
import { feedPlayer, type MomentOptions, shareMoment } from "./moment-posts";
import type { NamedThing, SystemPayloads } from "./system-posts";

type Id = string | mongoose.Types.ObjectId;

/**
 * Whether the player had this post before, also when it left the feed since:
 * something that happens once is never told again.
 */
async function told(
	kind: keyof SystemPayloads,
	userId: Id,
	about: Record<string, unknown>,
	session: MomentOptions["session"]
): Promise<boolean> {
	const post = await PostModel.exists({
		authorId: userId,
		kind,
		...about,
	}).session(session ?? null);
	return post !== null;
}

/** `userId` finished an MvM mission for the first time. */
export const shareMissionDone = (
	userId: Id,
	mission: { id: string; map: string; name: string },
	opts: MomentOptions
): Promise<void> => shareThings("mission_done", userId, [mission], opts);

const HOUR_SECONDS = 3600;
const FIRST_HOURS = [10, 50, 100, 250] as const;
/** From here on, every this many hours. */
const EVERY_HOURS = 500;

/** The highest milestone, in hours, passed between two totals; null for none. */
export function playtimeMilestone(
	beforeSeconds: number,
	afterSeconds: number
): number | null {
	const hours = afterSeconds / HOUR_SECONDS;
	const reached =
		hours >= EVERY_HOURS
			? Math.floor(hours / EVERY_HOURS) * EVERY_HOURS
			: FIRST_HOURS.findLast((milestone) => hours >= milestone);
	return reached && beforeSeconds / HOUR_SECONDS < reached ? reached : null;
}

/** `userId` played: their seconds before and after this. */
export async function sharePlaytime(
	userId: Id,
	beforeSeconds: number,
	afterSeconds: number,
	opts: MomentOptions
): Promise<void> {
	const hours = playtimeMilestone(beforeSeconds, afterSeconds);
	if (hours) {
		await shareMoment("playtime", userId, { hours }, () => ({ hours }), opts);
	}
}

/** Lower floors are reached in the first few tries. */
const CLIMB_FLOOR_MIN = 25;

/** `userId` has a new best of all time in the Climb. */
export async function shareClimbBest(
	userId: Id,
	floor: number,
	opts: MomentOptions
): Promise<void> {
	// A faster climb of the same floor raises the best too.
	if (
		floor < CLIMB_FLOOR_MIN ||
		(await told(
			"climb_best",
			userId,
			{ "payload.floor": { $gte: floor } },
			opts.session
		))
	) {
		return;
	}
	await shareMoment("climb_best", userId, { floor }, () => ({ floor }), opts);
}

/** The best places of a community goal get a post of their own. */
const COMMUNITY_PLACES = 3;

export async function shareCommunityPlace(
	userId: Id,
	place: SystemPayloads["community_place"],
	opts: MomentOptions
): Promise<void> {
	if (place.rank <= COMMUNITY_PLACES) {
		await shareMoment("community_place", userId, place, () => place, opts);
	}
}

/** `userId` opened the last door of a calendar they never missed a day of. */
export const shareAdventDone = (
	userId: Id,
	year: number,
	opts: MomentOptions
): Promise<void> =>
	shareMoment("advent_done", userId, { year }, () => ({ year }), opts);

const RATINGS_FIRST: readonly number[] = [10, 25, 50];
const RATINGS_EVERY = 100;

const ratingMilestone = (count: number): boolean =>
	RATINGS_FIRST.includes(count) || (count > 0 && count % RATINGS_EVERY === 0);

/** `userId` got a good trade rating. */
export async function shareReputation(
	userId: Id,
	opts: MomentOptions
): Promise<void> {
	const count = await TradeRatingModel.countDocuments({
		counted: true,
		ratedId: userId,
		removedAt: null,
		value: "positive",
	}).session(opts.session ?? null);
	if (!ratingMilestone(count)) {
		return;
	}
	// A rating that stops counting brings the same number round again.
	const before = await told(
		"reputation",
		userId,
		{ "payload.count": { $gte: count } },
		opts.session
	);
	const player = before ? null : await feedPlayer(userId, opts.session);
	if (player) {
		const payload = { count, steamId: player.steamId };
		await shareMoment("reputation", userId, payload, () => payload, opts);
	}
}

/** `userId` took the head of a player with a bounty (#52). */
export async function shareBountyHead(
	userId: Id,
	head: { inventoryId: Id; victimName: string; victimSteamId: string },
	opts: MomentOptions
): Promise<void> {
	const session = opts.session ?? null;
	const copy = await InventoryItemModel.findById(head.inventoryId)
		.select("itemId serial")
		.session(session)
		.lean<{ itemId: Id; serial?: number | null } | null>();
	const hidden = await ProfileModel.exists({
		"settings.privateProfile": true,
		steamId: head.victimSteamId,
	}).session(session);
	await shareThings(
		"bounty_head",
		userId,
		[
			{
				id: String(head.inventoryId),
				...(copy && { itemId: String(copy.itemId) }),
				...(copy?.serial && { serial: copy.serial }),
				name: hidden ? "a player" : head.victimName || "a player",
			},
		],
		opts
	);
}

/** `userId` handed in every card of a series. Its best card is the picture. */
export const shareCardSet = (
	userId: Id,
	series: { id: number; title: string },
	itemId: string | undefined,
	opts: MomentOptions
): Promise<void> =>
	shareThings(
		"card_set_done",
		userId,
		[{ id: `set-${series.id}`, name: series.title, ...(itemId && { itemId }) }],
		opts
	);

/** The items a player's Secret Santa gift held. */
export const shareSantaGift = (
	userId: Id,
	parcelId: Id,
	items: readonly NamedThing[],
	opts: MomentOptions
): Promise<void> =>
	shareThings(
		"santa_opened",
		userId,
		items.map((item, i) =>
			i === 0 ? { ...item, id: String(parcelId) } : item
		),
		opts
	);

/** Once a birthday: the job that calls this runs every hour. */
export async function shareBirthday(
	userId: Id,
	birthday: SystemPayloads["birthday"],
	opts: MomentOptions
): Promise<void> {
	const before = await told(
		"birthday",
		userId,
		{ "payload.year": birthday.year },
		opts.session
	);
	if (!before) {
		await shareMoment("birthday", userId, birthday, () => birthday, opts);
	}
}

/** Staff took a picture off the wall: it leaves the post about it. */
export async function withdrawScreenshot(key: string): Promise<void> {
	const post = await PostModel.findOne({
		deleted: DELETED.visible,
		kind: "screenshot_shared",
		"payload.things.id": key,
	})
		.select("authorId")
		.lean<{ authorId?: mongoose.Types.ObjectId | null } | null>();
	if (post?.authorId) {
		await withdrawThing("screenshot_shared", post.authorId, key);
	}
}

// The later moments of a player (#755, #163), each called by its event's own
// service like those in ./moment-events.ts. Most are small events that share
// one payload: what they are about, by name (NamedThings).
import { plainText } from "@hype/contracts/colour-codes";
import type { MomentKind } from "@hype/contracts/feed-settings";
import { findFlairItem } from "@hype/contracts/flair-catalog";
import { DELETED, type mongoose, PostModel } from "@hype/db";

import { type MomentOptions, shareMoment } from "./moment-posts";
import type { NamedThing, NamedThings, SystemPayloads } from "./system-posts";

type Id = string | mongoose.Types.ObjectId;

/** Names a post keeps; the rest is counted. */
const THINGS_KEPT = 12;

/** The kinds whose post only names things. */
export type ThingKind = Extract<
	MomentKind,
	| "bounty_head"
	| "card_set_done"
	| "collection_done"
	| "contract_done"
	| "flair_unlocked"
	| "item_crafted"
	| "loadout_shared"
	| "medal_earned"
	| "mission_done"
	| "pack_done"
	| "santa_opened"
	| "screenshot_shared"
	| "thread_new"
	| "trade_posted"
	| "trade_sold"
	| "vote_accepted"
	| "workshop_accepted"
>;

/** The visible post of `userId` that names the thing with this id. */
const postNaming = (kind: ThingKind, userId: Id, id: string) => ({
	authorId: userId,
	deleted: DELETED.visible,
	kind,
	"payload.things.id": id,
});

/**
 * One small event of `userId`, about these things. What a post in the feed
 * names already (a mission approved again) is not told twice.
 */
export async function shareThings(
	kind: ThingKind,
	userId: Id,
	about: readonly NamedThing[],
	opts: MomentOptions = {}
): Promise<void> {
	const things = about.flatMap((thing): NamedThing[] => {
		const { effect, id, itemId, map, name, serial, tf2 } = thing;
		const text = plainText(name).trim();
		return text
			? [
					{
						...(effect && { effect }),
						...(id && { id }),
						...(itemId && { itemId }),
						...(map && { map }),
						name: text,
						...(serial && { serial }),
						...(tf2 && { tf2 }),
					},
				]
			: [];
	});
	const [first] = things;
	if (!first) {
		return;
	}
	const told =
		first.id &&
		(await PostModel.exists(postNaming(kind, userId, first.id)).session(
			opts.session ?? null
		));
	if (told) {
		return;
	}
	const total = things.length;
	await shareMoment(
		kind,
		userId,
		{ count: 1, things: things.slice(0, THINGS_KEPT), total },
		(previous) => ({
			count: (previous.count ?? 0) + 1,
			things: [...things, ...(previous.things ?? [])].slice(0, THINGS_KEPT),
			total: (previous.total ?? 0) + total,
		}),
		opts
	);
}

/**
 * What a post is about is gone or private again (a deleted thread): it leaves
 * the post, and a post about nothing else leaves the feed.
 */
export async function withdrawThing(
	kind: ThingKind,
	userId: Id,
	id: string,
	session?: MomentOptions["session"]
): Promise<void> {
	const post = await PostModel.findOne(postNaming(kind, userId, id))
		.select("payload")
		.session(session ?? null)
		.lean<{
			_id: mongoose.Types.ObjectId;
			payload: Partial<NamedThings>;
		} | null>();
	if (!post) {
		return;
	}
	const { count = 1, things = [], total = 1 } = post.payload;
	const left = things.filter((thing) => thing.id !== id);
	const change =
		count > 1
			? {
					payload: {
						count: count - 1,
						things: left,
						total: Math.max(total - (things.length - left.length), left.length),
					},
				}
			: {
					deleted: DELETED.author,
					deletedAt: new Date(),
					deletedById: userId,
					deletedReason: "What this post was about is gone",
				};
	await PostModel.updateOne(
		{ _id: post._id },
		{ $set: change },
		{ session: session ?? undefined }
	);
}

/** What a post names has a new name (a thread with a new title). */
export async function renameThing(
	kind: ThingKind,
	userId: Id,
	{ id, name }: { id: string; name: string },
	session?: MomentOptions["session"]
): Promise<void> {
	const text = plainText(name).trim();
	if (text) {
		await PostModel.updateOne(
			postNaming(kind, userId, id),
			{ $set: { "payload.things.$.name": text } },
			{ session: session ?? undefined }
		);
	}
}

/** `userId` earned a piece of flair. */
export async function shareFlair(
	userId: Id,
	flairId: string,
	opts: MomentOptions
): Promise<void> {
	const name = findFlairItem(flairId)?.name;
	if (name) {
		await shareThings("flair_unlocked", userId, [{ name }], opts);
	}
}

/** The best places of a season get a post of their own. */
const SEASON_PLACES = 3;

export async function shareSeasonPlace(
	userId: Id,
	place: SystemPayloads["season_place"],
	opts: MomentOptions
): Promise<void> {
	if (place.rank <= SEASON_PLACES) {
		await shareMoment("season_place", userId, place, () => place, {
			...opts,
			refId: String(place.season),
			refType: "Season",
		});
	}
}

/** Real money, in US cents: a purchase below this is not news. */
const LARGE_PURCHASE_CENTS = 2000;
/** Titan+ has its own post, and what a gift is stays between the two. */
const LARGE_PURCHASES = new Set(["exp-pack", "giftcard"]);

/** `userId` paid for a product. Its post never says how much. */
export async function sharePurchase(
	userId: Id,
	{ currency, netAmount }: { currency: string; netAmount: number },
	slug: string,
	opts: MomentOptions
): Promise<void> {
	const large =
		currency.toLowerCase() === "usd" && netAmount >= LARGE_PURCHASE_CENTS;
	if (large && LARGE_PURCHASES.has(slug)) {
		await shareMoment(
			"big_purchase",
			userId,
			{ count: 1, what: slug },
			(previous) => ({ count: (previous.count ?? 0) + 1, what: slug }),
			opts
		);
	}
}

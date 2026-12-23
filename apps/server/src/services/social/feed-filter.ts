// Which posts a feed scope may show one viewer: visible ones, minus the news
// they hid, guild-only posts for the guild's members alone. A player's own
// timeline has what they wrote in guestbooks too (#1552), the feeds do not.
import {
	FEED_RARITIES,
	type FeedChoice,
	FILTER_KINDS,
	NO_FILTER,
	RARITY_KINDS,
	rarityLabel,
} from "@hype/contracts/feed-kinds";
import type { FeedScope } from "@hype/contracts/news";
import {
	DELETED,
	GuestbookPostModel,
	GuildMemberModel,
	mongoose,
	WITH_GUESTBOOK,
	WITH_GUILD_ONLY,
} from "@hype/db";
import { closedGuestbooks } from "../guilds/post-access";
import { blockedIdsOf } from "./block-checks";
import { followingFeedAuthors } from "./follow-lists";
import { GUILD_NEWS_KINDS } from "./moment-posts";
import { loadNewsPrefs, newsFeedFilter } from "./news/prefs";
import { displayablePostFilter } from "./post-visibility";
import type { Viewer } from "./viewer";

const { ObjectId } = mongoose.Types;

type ObjectIdT = mongoose.Types.ObjectId;

/** A filter no post matches (the Following feed of a signed-out viewer). */
const NOTHING = { _id: { $exists: false } };

export interface FeedFilter {
	filter: Record<string, unknown>;
	/**
	 * WITH_GUILD_ONLY when the filter keeps others' guild-only posts out,
	 * WITH_GUESTBOOK when it keeps out the guestbooks the viewer can't read.
	 */
	options: Record<string, unknown>;
}

/** The guilds the viewer is a member of right now (one at most today). */
export async function guildsOf(viewer: Viewer | null): Promise<ObjectIdT[]> {
	if (!viewer) {
		return [];
	}
	const rows = await GuildMemberModel.find(
		{ userId: new ObjectId(viewer.id) },
		"guildId"
	).lean<{ guildId: ObjectIdT }[]>();
	return rows.map((row) => row.guildId);
}

/**
 * Guild posts in the feed (#741). A guild-only post shows to the members its
 * guild has right now and to nobody else, staff included (they read them on
 * the guild page). `ownGuild` (the Guild scope, the filter's My Guild) is the
 * viewer's guild alone: its posts and the posts about its founding, who
 * joined and who leads it.
 */
function guildClauses(
	ownGuild: boolean,
	guilds: ObjectIdT[]
): Record<string, unknown>[] {
	const mine = { guildId: { $in: guilds } };
	const clauses: Record<string, unknown>[] = [
		{ $or: [{ guildOnly: { $ne: true } }, mine] },
	];
	if (ownGuild) {
		const news = {
			kind: { $in: [...GUILD_NEWS_KINDS] },
			refId: { $in: guilds.map(String) },
		};
		clauses.push({ $or: [mine, news] });
	}
	return clauses;
}

/**
 * The kinds and the rarity a player filters by (#1707). A post of a kind
 * without a switch always shows. The list the database reads is the shorter
 * one: `{ kind, deleted, createdAt }` serves a few kinds, `{ deleted,
 * createdAt }` the rest.
 */
export function kindClauses({
	off,
	rarity,
}: Pick<FeedChoice, "off" | "rarity">): Record<string, unknown>[] {
	const hidden = new Set<string>(off);
	const on = FILTER_KINDS.filter((kind) => !hidden.has(kind));
	const clauses: Record<string, unknown>[] = [];
	if (off.length > 0) {
		clauses.push({
			kind: on.length < off.length ? { $in: on } : { $nin: [...off] },
		});
	}
	if (rarity) {
		const enough = FEED_RARITIES.slice(FEED_RARITIES.indexOf(rarity));
		clauses.push({
			$or: [
				{ kind: { $nin: [...RARITY_KINDS] } },
				{ "payload.items.quality": { $in: enough.map(rarityLabel) } },
			],
		});
	}
	return clauses;
}

/** The private guestbooks a player wrote in that the viewer may not read. */
async function closedGuestbooksOf(
	authorId: ObjectIdT,
	viewer: Viewer | null
): Promise<ObjectIdT[]> {
	const owners = await GuestbookPostModel.distinct("guestbookOfId", {
		authorId,
		deleted: DELETED.visible,
	});
	return closedGuestbooks(owners as ObjectIdT[], viewer);
}

const noneOf = (field: string, ids: ObjectIdT[]): Record<string, unknown>[] =>
	ids.length > 0 ? [{ [field]: { $nin: ids } }] : [];

/** Whose posts are asked for: the scope's, or the filter's. */
function whose(scope: FeedScope, { from }: FeedChoice) {
	return {
		following: scope === "following" || from === "following",
		ownGuild: scope === "guild" || from === "guild",
	};
}

/**
 * Visible posts of the scope, minus what the viewer hid (news choices) and
 * what the feed's filter leaves out (`choice`; a profile timeline has none).
 */
export async function feedFilter(
	q: { authorId?: string; choice?: FeedChoice; scope?: FeedScope },
	viewer: Viewer | null
): Promise<FeedFilter> {
	const scope = q.scope ?? "all";
	const choice = q.authorId ? NO_FILTER : (q.choice ?? NO_FILTER);
	const { following, ownGuild } = whose(scope, choice);
	if ((following || ownGuild) && !viewer) {
		return { filter: NOTHING, options: {} };
	}
	const author = q.authorId ? new ObjectId(q.authorId) : null;
	const [prefs, authors, guilds, blocked, closed] = await Promise.all([
		loadNewsPrefs(viewer?.id ?? null),
		// A profile timeline (`authorId`) is one author whatever the scope.
		following && viewer && !q.authorId ? followingFeedAuthors(viewer) : null,
		guildsOf(viewer),
		// Also on a profile timeline: a blocked player's posts are hidden there
		// until the viewer unblocks them (#1313).
		blockedIdsOf(viewer?.id),
		author ? closedGuestbooksOf(author, viewer) : [],
	]);
	if (ownGuild && guilds.length === 0) {
		return { filter: NOTHING, options: {} };
	}
	// Under $and: the cursor and `after` reads bring an $or of their own, and
	// `authorId` may be taken by the Following authors.
	const and = [
		...(guilds.length > 0 ? guildClauses(ownGuild, guilds) : []),
		...noneOf("authorId", blocked),
		...noneOf("guestbookOfId", closed),
		...kindClauses(choice),
	];
	return {
		filter: {
			deleted: DELETED.visible,
			...displayablePostFilter(),
			...newsFeedFilter(scope, prefs),
			...(authors ? { authorId: { $in: authors } } : {}),
			...(author ? { authorId: author } : {}),
			...(and.length > 0 ? { $and: and } : {}),
		},
		// Without guilds the model leaves every guild-only post out by itself.
		options: {
			...(guilds.length > 0 ? WITH_GUILD_ONLY : {}),
			...(author ? WITH_GUESTBOOK : {}),
		},
	};
}

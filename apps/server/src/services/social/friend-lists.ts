// The lists of the friends feature (#149): a player's friends, newest
// friendship first, and the viewer's own open requests, received and sent.

import { FOLLOW_MAX } from "@hype/contracts/follows";
import type {
	FriendListPage,
	FriendRequestKind,
} from "@hype/contracts/friend-requests";
import { FollowModel, type mongoose } from "@hype/db";
import {
	cursorFilter,
	cursorPage,
	decodeCursor,
	InvalidCursorError,
} from "@hype/db/lib/pagination";

import { type AuthorSummary, loadAuthors } from "./authors";
import { socialForbidden } from "./errors";
import { viewerLinks } from "./follow-lists";
import { mutualFriends } from "./follows";
import { canViewFriends } from "./friends";
import { canViewProfile, loadProfileDoc } from "./profiles";
import type { Viewer } from "./viewer";

type ObjectId = mongoose.Types.ObjectId;

interface PageQuery {
	cursor?: string;
	limit: number;
}

/** The rows with their player cards; a deleted account's row is left out. */
async function withPlayers(
	rows: { since: Date; userId: ObjectId }[],
	viewer: Viewer | null
) {
	const ids = rows.map((row) => row.userId);
	const [cards, links] = await Promise.all([
		loadAuthors(ids),
		viewerLinks(viewer, ids),
	]);
	return rows.flatMap((row) => {
		const id = String(row.userId);
		const player = cards.get(id);
		return player
			? [
					{
						followsYou: links.followsYou.has(id),
						following: links.following.has(id),
						player,
						since: row.since.toISOString(),
					},
				]
			: [];
	});
}

/** Rows after the cursor, for a list held in memory (newest first). */
function afterCursor(
	rows: { since: Date; userId: ObjectId }[],
	cursor: string | undefined
) {
	if (!cursor) {
		return rows;
	}
	const decoded = decodeCursor(cursor);
	if (!(decoded && decoded.value instanceof Date)) {
		throw new InvalidCursorError();
	}
	const at = decoded.value.getTime();
	return rows.filter((row) => {
		const since = row.since.getTime();
		return since < at || (since === at && String(row.userId) < decoded.id);
	});
}

/**
 * One page of a player's friends. Throws FORBIDDEN when the profile is
 * private or its owner does not show the list to this viewer.
 */
export async function listFriends(
	steamId: string,
	page: PageQuery,
	viewer: Viewer | null
): Promise<FriendListPage<AuthorSummary>> {
	const profile = await loadProfileDoc(steamId);
	if (!canViewProfile(profile, viewer)) {
		throw socialForbidden("This profile is private.");
	}
	if (!(await canViewFriends(profile, viewer))) {
		throw socialForbidden("This player keeps their friends list private.");
	}
	// At most FOLLOW_MAX rows of two ids and a date: sorted here, because the
	// date of a friendship is the later of two follows.
	const friends = (await mutualFriends(profile.userId, FOLLOW_MAX)).sort(
		(a, b) =>
			b.since.getTime() - a.since.getTime() ||
			String(b.userId).localeCompare(String(a.userId))
	);
	const rows = cursorPage(
		afterCursor(friends, page.cursor).slice(0, page.limit + 1),
		page.limit,
		(row) => ({ id: row.userId, v: row.since })
	);
	return {
		items: await withPlayers(rows.items, viewer),
		nextCursor: rows.nextCursor,
		total: friends.length,
	};
}

/**
 * One page of the viewer's own open requests. A request the viewer declined
 * is gone from `received`; its sender still sees it under `sent`.
 */
export async function listFriendRequests(
	kind: FriendRequestKind,
	page: PageQuery,
	viewer: Viewer & { userId: ObjectId }
): Promise<FriendListPage<AuthorSummary>> {
	const received = kind === "received";
	// `$exists: true` is what lets the two partial indexes answer this.
	const open = {
		friendAskedAt: { $exists: true },
		...(received
			? { followeeId: viewer.userId, friendDeclinedAt: { $exists: false } }
			: { followerId: viewer.userId }),
	};
	const [docs, total] = await Promise.all([
		FollowModel.find({
			...open,
			...cursorFilter(page.cursor, "friendAskedAt", -1),
		})
			.sort({ friendAskedAt: -1, _id: -1 })
			.limit(page.limit + 1)
			.lean<
				{
					_id: ObjectId;
					followeeId: ObjectId;
					followerId: ObjectId;
					friendAskedAt: Date;
				}[]
			>(),
		FollowModel.countDocuments(open),
	]);
	const rows = cursorPage(docs, page.limit, (doc) => ({
		id: doc._id,
		v: doc.friendAskedAt,
	}));
	return {
		items: await withPlayers(
			rows.items.map((doc) => ({
				since: doc.friendAskedAt,
				userId: received ? doc.followerId : doc.followeeId,
			})),
			viewer
		),
		nextCursor: rows.nextCursor,
		total,
	};
}

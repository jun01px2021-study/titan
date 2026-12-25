// A player's website notifications in game (#1933), for `!inbox`: the same
// rows, search, links and read state as titan.tf/notifications
// (services/core/notifications), as plain text for a menu. The route has
// already checked that the player is on the calling server.
import { markdownText } from "@hype/contracts/markdown-text";
import { NotificationModel, ProfileModel } from "@hype/db";
import { cursorFilter, cursorPage } from "@hype/db/lib/pagination";
import type {
	GameInboxItem,
	GameInboxQuery,
	GameInboxReadBody,
	GameInboxReadResult,
	GameInboxResponse,
} from "@hype/game-contract";

import { loadNotificationRewards } from "../../core/notification-rewards";
import { linkFor, notificationViewQuery } from "../../core/notifications";
import { markNotifications } from "../../core/notifications-read";
import { quoteLikedPosts } from "../../social/like-quotes";
import { stripGameMarkup } from "./util";

/** Longest heading and text, in characters. */
const TITLE_MAX = 120;
const TEXT_MAX = 1200;

async function userIdOf(steamId: string): Promise<string | null> {
	const profile = await ProfileModel.findOne({ steamId })
		.select({ userId: 1 })
		.lean();
	return profile?.userId ? String(profile.userId) : null;
}

const unreadOf = async (userId: string): Promise<number> =>
	await NotificationModel.countDocuments({
		...notificationViewQuery(userId, {}),
		read: false,
	});

const plain = (text: string, max: number): string =>
	stripGameMarkup(markdownText(text), max);

/**
 * What a row says. "Alpha liked your post: ..." speaks for itself; a message
 * from nobody follows its title, as on the website.
 */
function wordsOf(
	row: { senderId?: unknown; title: string; type: string },
	message: string
): Pick<GameInboxItem, "text" | "title"> {
	const text = plain(message, TEXT_MAX);
	if (row.senderId && text) {
		return { text, title: "" };
	}
	return { text, title: plain(row.title || row.type, TITLE_MAX) };
}

/** One page of the player's notifications, newest first. */
export async function listInbox(
	steamId: string,
	{ cursor, limit, q }: GameInboxQuery
): Promise<GameInboxResponse> {
	const userId = await userIdOf(steamId);
	if (!userId) {
		return { items: [], nextCursor: null, unread: 0 };
	}
	const [docs, unread] = await Promise.all([
		NotificationModel.find({
			$and: [
				notificationViewQuery(userId, { q }),
				cursorFilter(cursor, "createdAt", -1),
			],
		})
			.sort({ createdAt: -1, _id: -1 })
			.limit(limit + 1)
			.lean(),
		unreadOf(userId),
	]);
	const page = cursorPage(docs, limit, (d) => ({ id: d._id, v: d.createdAt }));
	const [quoted, rewards] = await Promise.all([
		quoteLikedPosts(page.items, userId),
		loadNotificationRewards(page.items),
	]);
	return {
		items: page.items.map((n) => {
			const id = String(n._id);
			const message =
				quoted.get(id) ?? (n.senderId ? null : rewards.get(id)?.text);
			return {
				at: Math.max(0, Math.floor(n.createdAt.getTime() / 1000)),
				id,
				link: linkFor(n, steamId) ?? "",
				read: n.read,
				...wordsOf(n, message ?? n.message),
			};
		}),
		nextCursor: page.nextCursor,
		unread,
	};
}

/**
 * Marks one notification of the player read, or all of them; somebody else's
 * id does nothing.
 */
export async function readInbox(
	steamId: string,
	body: GameInboxReadBody
): Promise<GameInboxReadResult> {
	const userId = await userIdOf(steamId);
	if (!userId) {
		return { unread: 0 };
	}
	await markNotifications(
		{ sessionId: null, userId },
		"all" in body ? "all" : [body.id]
	);
	return { unread: await unreadOf(userId) };
}

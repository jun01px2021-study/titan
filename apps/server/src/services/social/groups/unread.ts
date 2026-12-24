// Guild and group chats in the number beside Messages (#1964): those with
// something unread, muted ones not.
import type { mongoose } from "@hype/db";

import type { NewList } from "../../whats-new/lists";
import { type NewsPlayer, userObjectId } from "../../whats-new/player-lists";
import { blockedIdsOf } from "../block-checks";
import { newMessages } from "../messages/unread";
import { openGroups, openGuildChat } from "./access";
import { unreadIn } from "./shown";

type Item = NewList["items"][number];

async function newGroupChats(
	userId: mongoose.Types.ObjectId,
	since: Date
): Promise<Item[]> {
	const [guild, groups] = await Promise.all([
		openGuildChat(userId),
		openGroups(userId),
	]);
	const chats = [...(guild ? [guild] : []), ...groups].filter(
		(chat) =>
			!chat.me.muted && chat.lastAt > since && chat.seq > chat.me.readSeq
	);
	if (chats.length === 0) {
		return [];
	}
	const blocked = await blockedIdsOf(userId);
	const unread = await Promise.all(
		chats.map((chat) => unreadIn(chat, userId, blocked))
	);
	return chats
		.filter((_, index) => (unread[index] ?? 0) > 0)
		.map((chat) => ({ at: chat.lastAt, id: String(chat._id) }));
}

/** Everything unread on the messages page: private, guild and group chats. */
export async function newChatMessages(
	player: NewsPlayer,
	since: Date
): Promise<NewList> {
	const [direct, chats] = await Promise.all([
		newMessages(player, since),
		newGroupChats(userObjectId(player.id), since),
	]);
	return {
		...direct,
		items: [...direct.items, ...chats].sort(
			(a, b) => b.at.getTime() - a.at.getTime()
		),
	};
}

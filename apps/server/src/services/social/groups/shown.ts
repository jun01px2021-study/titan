// What the viewer of a guild or group chat gets of its messages (#1964):
// which ones exist for them, and each as the contract shows it. The page, the
// list, unread counts, a send's answer and a removal all go through here.
import type { GroupChatCard, GroupMessage } from "@hype/contracts/group-chats";
import { GROUP_CHAT_UNREAD_MAX } from "@hype/contracts/group-chats-limits";
import {
	canKickRank,
	type GuildRank,
	guildCan,
} from "@hype/contracts/guilds-limits";
import { GroupMessageModel, GuildMemberModel, type mongoose } from "@hype/db";

import { shownMentions } from "../../chat/mention-people";
import type { StoredMention } from "../../chat/mentions";
import { type AuthorSummary, loadAuthors } from "../authors";
import { notByBlocked } from "../block-checks";
import type { OpenChat } from "./access";
import type { Ticks } from "./ticks";

type ObjectId = mongoose.Types.ObjectId;

export interface MessageRow {
	_id: ObjectId;
	chatId: ObjectId;
	createdAt: Date;
	mentions?: StoredMention[] | null;
	removedAt?: Date | null;
	senderId: ObjectId;
	seq: number;
	text: string;
}

export const MESSAGE_FIELDS = {
	chatId: 1,
	createdAt: 1,
	mentions: 1,
	removedAt: 1,
	senderId: 1,
	seq: 1,
	text: 1,
} as const;

/** The messages that exist for this member: since joining, no blocked ones. */
export const visibleTo = (
	chat: OpenChat,
	blocked: readonly ObjectId[],
	range: { above?: number; below?: number } = {}
) => ({
	chatId: chat._id,
	seq: {
		$gt: Math.max(chat.me.sinceSeq, range.above ?? 0),
		...(range.below ? { $lt: range.below } : {}),
	},
	...notByBlocked("senderId", blocked),
});

/** Unread messages of others, counted up to what a counter shows. */
export async function unreadIn(
	chat: OpenChat,
	viewerId: ObjectId,
	blocked: readonly ObjectId[]
): Promise<number> {
	if (chat.seq <= chat.me.readSeq) {
		return 0;
	}
	return await GroupMessageModel.countDocuments(
		{
			...visibleTo(chat, [...blocked, viewerId], { above: chat.me.readSeq }),
			removedAt: null,
		},
		{ limit: GROUP_CHAT_UNREAD_MAX }
	);
}

/** Current guild ranks of `userIds`; whoever left has none. */
async function ranksIn(
	chat: OpenChat,
	userIds: readonly ObjectId[]
): Promise<Map<string, GuildRank>> {
	const rows = await GuildMemberModel.find(
		{ guildId: chat._id, userId: { $in: [...userIds] } },
		{ rank: 1, userId: 1 }
	).lean<{ rank: GuildRank; userId: ObjectId }[]>();
	return new Map(rows.map((row) => [String(row.userId), row.rank]));
}

/**
 * Whose messages the viewer may remove: always their own; in a group its
 * owner everybody's; in a guild whoever may moderate, over the ranks they
 * could kick and over players who are no longer in.
 */
export async function removalRule(
	chat: OpenChat,
	viewerId: ObjectId,
	senderIds: readonly ObjectId[]
): Promise<(senderId: ObjectId) => boolean> {
	const mine = (senderId: ObjectId) => senderId.equals(viewerId);
	if (chat.kind === "group") {
		return (senderId) => mine(senderId) || chat.rank === "owner";
	}
	if (!guildCan(chat.rank, "moderate")) {
		return mine;
	}
	const ranks = await ranksIn(chat, senderIds);
	return (senderId) => {
		const rank = ranks.get(String(senderId));
		return mine(senderId) || !rank || canKickRank(chat.rank, rank);
	};
}

function ticked(
	row: MessageRow,
	ticks: Ticks | null
): Pick<GroupMessage<AuthorSummary>, "readByAll"> {
	const counting = ticks?.countingFor(row) ?? [];
	return counting.length > 0
		? { readByAll: counting.every((party) => party.readSeq >= row.seq) }
		: {};
}

/** Messages of one chat as its viewer sees them, in the order given. */
export async function shownMessages(
	chat: OpenChat,
	viewerId: ObjectId,
	rows: readonly MessageRow[],
	ticks: Ticks | null = null
): Promise<GroupMessage<AuthorSummary>[]> {
	if (rows.length === 0) {
		return [];
	}
	const senders = [
		...new Map(
			rows.map((row) => [String(row.senderId), row.senderId])
		).values(),
	];
	const [people, mayRemove, mentions] = await Promise.all([
		loadAuthors(senders),
		removalRule(chat, viewerId, senders),
		shownMentions(
			rows
				.filter((row) => !row.removedAt)
				.map((row) => ({
					_id: row._id,
					mentions: row.mentions,
					message: row.text,
				}))
		),
	]);
	return rows.map((row) => {
		const removed = Boolean(row.removedAt);
		const mine = row.senderId.equals(viewerId);
		const named = mentions.get(String(row._id));
		return {
			at: row.createdAt.toISOString(),
			canRemove: !removed && mayRemove(row.senderId),
			id: String(row._id),
			mine,
			removed,
			sender: people.get(String(row.senderId)) ?? null,
			seq: row.seq,
			// What was removed is gone for everyone, staff of the chat too.
			text: removed ? "" : row.text,
			...(named ? { mentions: named } : {}),
			...(mine && !removed ? ticked(row, ticks) : {}),
		};
	});
}

export const chatCard = (chat: OpenChat): GroupChatCard => ({
	guild: chat.guild && {
		color: chat.guild.color,
		emblem: chat.guild.emblem,
		tag: chat.guild.tag,
	},
	id: String(chat._id),
	kind: chat.kind,
	memberCount: chat.guild?.memberCount ?? chat.memberCount,
	muted: chat.me.muted,
	name: chat.guild?.name ?? chat.name ?? "",
	picture: chat.pictureUrl ?? null,
	ref: chat.kind === "guild" ? "guild" : String(chat._id),
});

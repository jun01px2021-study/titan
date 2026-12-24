// The players of a guild or group chat (#1964), and who is writing now.

import { CHAT_TYPING_VISIBLE_SECONDS } from "@hype/contracts/chat-limits";
import type {
	GroupChatMembers,
	GroupChatRank,
	GroupTyping,
} from "@hype/contracts/group-chats";
import { canKickRank } from "@hype/contracts/guilds-limits";
import {
	GroupChatMemberModel,
	GroupInviteModel,
	GroupSignalModel,
	GuildMemberModel,
	type mongoose,
} from "@hype/db";

import { type AuthorSummary, loadAuthors } from "../authors";
import { blockedIdsOf, blockersAmong } from "../block-checks";
import { type OpenChat, openChat, silencedError } from "./access";
import { memberIdsOf } from "./signals";

type ObjectId = mongoose.Types.ObjectId;

interface MemberRow {
	joinedAt: Date;
	rank: GroupChatRank;
	silenced: boolean;
	userId: ObjectId;
}

const RANK_ORDER: Record<GroupChatRank, number> = {
	member: 2,
	officer: 1,
	owner: 0,
};

async function memberRows(chat: OpenChat): Promise<MemberRow[]> {
	const states = await GroupChatMemberModel.find(
		{ chatId: chat._id, kind: chat.kind },
		{ joinedAt: 1, silencedAt: 1, userId: 1 }
	).lean<{ joinedAt: Date; silencedAt?: Date | null; userId: ObjectId }[]>();
	if (chat.kind === "group") {
		return states.map((row) => ({
			joinedAt: row.joinedAt,
			rank: chat.ownerId?.equals(row.userId) ? "owner" : "member",
			silenced: false,
			userId: row.userId,
		}));
	}
	const silenced = new Set(
		states.filter((row) => row.silencedAt).map((row) => String(row.userId))
	);
	const members = await GuildMemberModel.find(
		{ guildId: chat._id },
		{ joinedAt: 1, rank: 1, userId: 1 }
	).lean<Omit<MemberRow, "silenced">[]>();
	return members.map((row) => ({
		joinedAt: row.joinedAt,
		rank: row.rank,
		silenced: silenced.has(String(row.userId)),
		userId: row.userId,
	}));
}

/** Everybody in the chat, by rank, then who joined first. */
export async function listMembers(
	viewerId: ObjectId,
	ref: string
): Promise<GroupChatMembers<AuthorSummary>> {
	const chat = await openChat(viewerId, ref);
	const owns = chat.kind === "group" && chat.rank === "owner";
	const [rows, invites] = await Promise.all([
		memberRows(chat),
		owns
			? GroupInviteModel.find(
					{ chatId: chat._id, state: "open" },
					{ userId: 1 }
				)
					.sort({ at: 1 })
					.lean<{ userId: ObjectId }[]>()
			: [],
	]);
	const people = await loadAuthors(
		[...rows, ...invites].map((row) => row.userId)
	);
	rows.sort(
		(a, b) =>
			RANK_ORDER[a.rank] - RANK_ORDER[b.rank] ||
			a.joinedAt.getTime() - b.joinedAt.getTime()
	);
	return {
		invited: invites.flatMap((row) => people.get(String(row.userId)) ?? []),
		items: rows.flatMap((row) => {
			const player = people.get(String(row.userId));
			const me = row.userId.equals(viewerId);
			return player
				? [
						{
							canRemove: owns && !me,
							canSilence:
								chat.kind === "guild" &&
								!me &&
								canKickRank(chat.rank, row.rank),
							joinedAt: row.joinedAt.toISOString(),
							player,
							rank: row.rank,
							silenced: row.silenced,
						},
					]
				: [];
		}),
	};
}

/** Tells the others that the viewer is writing. Those who blocked them miss. */
export async function markTyping(
	viewerId: ObjectId,
	ref: string
): Promise<void> {
	const chat = await openChat(viewerId, ref);
	if (chat.me.silencedAt) {
		throw silencedError();
	}
	const others = (await memberIdsOf(chat)).filter((id) => !id.equals(viewerId));
	const blockers = await blockersAmong(viewerId, others);
	await GroupSignalModel.create({
		audience: others.filter((id) => !blockers.has(String(id))),
		chatId: chat._id,
		createdAt: new Date(),
		kind: "typing",
		userId: viewerId,
	});
}

/** Who else is writing now. */
export async function typingIn(
	viewerId: ObjectId,
	ref: string
): Promise<GroupTyping<AuthorSummary>> {
	const chat = await openChat(viewerId, ref);
	const since = new Date(Date.now() - CHAT_TYPING_VISIBLE_SECONDS * 1000);
	const [members, blocked, writing] = await Promise.all([
		memberIdsOf(chat),
		blockedIdsOf(viewerId),
		GroupSignalModel.distinct("userId", {
			chatId: chat._id,
			createdAt: { $gt: since },
			kind: "typing",
		}),
	]);
	const hidden = new Set([viewerId, ...blocked].map(String));
	const now = new Set(writing.map(String));
	const people = await loadAuthors(
		members.filter((id) => now.has(String(id)) && !hidden.has(String(id)))
	);
	return { items: [...people.values()] };
}

// The one way into a guild or group chat (#1964). Every route opens the chat
// for the signed-in player first, and everything after that works on what
// this file answers. Who may in is asked anew on each request:
//
// - a guild chat goes by `guild_members`, the guild's own list. The chat's
//   row about a player (what they read, muted) is made when they first open
//   it and says nothing about whether they are still in the guild;
// - a group goes by its own member rows.
//
// Whoever is not in gets the same "not found" as for a chat that never was,
// staff too: staff read a message only through a report on it
// (services/support/submissions/group-message-record.ts).
import type { GroupChatRank } from "@hype/contracts/group-chats";
import {
	GroupChatMemberModel,
	GroupChatModel,
	GroupMessageModel,
	GuildMemberModel,
	GuildModel,
	mongoose,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";

import { SocialError } from "../errors";

type ObjectId = mongoose.Types.ObjectId;
type Session = mongoose.ClientSession;

export interface ChatRow {
	_id: ObjectId;
	kind: "guild" | "group";
	lastAt: Date;
	memberCount: number;
	name?: string | null;
	ownerId?: ObjectId | null;
	pictureId?: ObjectId | null;
	pictureUrl?: string | null;
	seq: number;
}

/** What a chat keeps about one player in it. */
export interface MemberState {
	joinedAt: Date;
	muted: boolean;
	readAt?: Date | null;
	readSeq: number;
	silencedAt?: Date | null;
	/** Messages up to this one were sent before they joined. */
	sinceSeq: number;
	userId: ObjectId;
}

interface GuildCard {
	_id: ObjectId;
	color: string;
	emblem: string;
	memberCount: number;
	name: string;
	tag: string;
}

/** A chat its reader is in. Only this file makes one. */
export interface OpenChat extends ChatRow {
	guild: GuildCard | null;
	me: MemberState;
	rank: GroupChatRank;
}

export const chatNotFound = () =>
	new SocialError(404, "CHAT_NOT_FOUND", "You are not in this chat.");

export const messageNotFound = () =>
	new SocialError(404, "MESSAGE_NOT_FOUND", "That message does not exist.");

export const notAllowed = (message: string) =>
	new SocialError(403, "NOT_ALLOWED", message);

export const guildChatError = () =>
	new SocialError(
		400,
		"GUILD_CHAT",
		"A guild chat goes with the guild. Change it on the guild's page."
	);

const STATE_FIELDS = {
	joinedAt: 1,
	muted: 1,
	readAt: 1,
	readSeq: 1,
	silencedAt: 1,
	sinceSeq: 1,
	userId: 1,
} as const;

/** The guild's chat row, made on the first look. */
async function guildChatRow(guildId: ObjectId): Promise<ChatRow> {
	const found = await GroupChatModel.findById(guildId).lean<ChatRow>();
	if (found) {
		return found;
	}
	const now = new Date();
	try {
		await GroupChatModel.updateOne(
			{ _id: guildId },
			{
				$setOnInsert: {
					createdAt: now,
					kind: "guild",
					lastAt: now,
					memberCount: 0,
					seq: 0,
				},
			},
			{ upsert: true }
		);
	} catch (error) {
		// Two players opened a new chat at once: one row is all it takes.
		if (!isDuplicateKeyError(error)) {
			throw error;
		}
	}
	const made = await GroupChatModel.findById(guildId).lean<ChatRow>();
	if (!made) {
		throw chatNotFound();
	}
	return made;
}

/**
 * The chat's row about a guild member, made or started over when they joined
 * (again) since. A silence stays: leaving the guild and coming back does not
 * end it.
 */
export async function guildMemberState(
	guildId: ObjectId,
	member: { joinedAt: Date; userId: ObjectId }
): Promise<MemberState> {
	const mine = { chatId: guildId, userId: member.userId };
	const found = await GroupChatMemberModel.findOne(
		mine,
		STATE_FIELDS
	).lean<MemberState>();
	if (found && found.joinedAt.getTime() === member.joinedAt.getTime()) {
		return found;
	}
	const before = await GroupMessageModel.findOne(
		{ chatId: guildId, createdAt: { $lt: member.joinedAt } },
		{ seq: 1 }
	)
		.sort({ createdAt: -1 })
		.lean<{ seq: number }>();
	const sinceSeq = before?.seq ?? 0;
	try {
		await GroupChatMemberModel.updateOne(
			{ ...mine, joinedAt: { $ne: member.joinedAt } },
			{
				$set: {
					joinedAt: member.joinedAt,
					kind: "guild",
					readAt: null,
					readSeq: sinceSeq,
					sinceSeq,
				},
				$setOnInsert: { muted: false, silencedAt: null },
			},
			{ upsert: true }
		);
	} catch (error) {
		// Another request of theirs made the row in between.
		if (!isDuplicateKeyError(error)) {
			throw error;
		}
	}
	const made = await GroupChatMemberModel.findOne(
		mine,
		STATE_FIELDS
	).lean<MemberState>();
	if (!made) {
		throw chatNotFound();
	}
	return made;
}

/** The chat of the player's guild, or null when they are in none. */
export async function openGuildChat(
	viewerId: ObjectId
): Promise<OpenChat | null> {
	const member = await GuildMemberModel.findOne(
		{ userId: viewerId },
		{ guildId: 1, joinedAt: 1, rank: 1, userId: 1 }
	).lean<{
		guildId: ObjectId;
		joinedAt: Date;
		rank: GroupChatRank;
		userId: ObjectId;
	}>();
	if (!member) {
		return null;
	}
	const guild = await GuildModel.findById(member.guildId, {
		color: 1,
		emblem: 1,
		memberCount: 1,
		name: 1,
		tag: 1,
	}).lean<GuildCard>();
	if (!guild) {
		return null;
	}
	const [chat, me] = await Promise.all([
		guildChatRow(guild._id),
		guildMemberState(guild._id, member),
	]);
	return { ...chat, guild, me, rank: member.rank };
}

const asOpenGroup = (chat: ChatRow, me: MemberState): OpenChat => ({
	...chat,
	guild: null,
	me,
	rank: chat.ownerId?.equals(me.userId) ? "owner" : "member",
});

/** Every group the player is in. */
export async function openGroups(viewerId: ObjectId): Promise<OpenChat[]> {
	const mine = await GroupChatMemberModel.find(
		{ kind: "group", userId: viewerId },
		{ ...STATE_FIELDS, chatId: 1 }
	).lean<(MemberState & { chatId: ObjectId })[]>();
	const chats = await GroupChatModel.find({
		_id: { $in: mine.map((row) => row.chatId) },
		kind: "group",
	}).lean<ChatRow[]>();
	const byId = new Map(chats.map((chat) => [String(chat._id), chat]));
	return mine.flatMap((me) => {
		const chat = byId.get(String(me.chatId));
		return chat ? [asOpenGroup(chat, me)] : [];
	});
}

/**
 * The chat `ref` ("guild", or a group's id) as the signed-in player sees it.
 * Throws 404 CHAT_NOT_FOUND for everybody who is not in it now.
 */
export async function openChat(
	viewerId: ObjectId,
	ref: string
): Promise<OpenChat> {
	if (ref === "guild") {
		const guildChat = await openGuildChat(viewerId);
		if (!guildChat) {
			throw chatNotFound();
		}
		return guildChat;
	}
	const chatId = new mongoose.Types.ObjectId(ref);
	// `kind` keeps the rows about guild members out: those prove nothing.
	const [me, chat] = await Promise.all([
		GroupChatMemberModel.findOne(
			{ chatId, kind: "group", userId: viewerId },
			STATE_FIELDS
		).lean<MemberState>(),
		GroupChatModel.findOne({ _id: chatId, kind: "group" }).lean<ChatRow>(),
	]);
	if (!(me && chat)) {
		throw chatNotFound();
	}
	return asOpenGroup(chat, me);
}

/** A group (never a guild chat), for what only groups have. */
export async function openGroup(
	viewerId: ObjectId,
	ref: string
): Promise<OpenChat> {
	const chat = await openChat(viewerId, ref);
	if (chat.kind === "guild") {
		throw guildChatError();
	}
	return chat;
}

export const silencedError = () =>
	new SocialError(
		403,
		"SILENCED",
		"An officer muted you in this chat. You can still read it."
	);

/**
 * Asked again inside the transaction of a send: whoever was taken out or
 * silenced since the request began writes nothing.
 */
export async function assertMayWrite(
	chat: OpenChat,
	viewerId: ObjectId,
	session: Session
): Promise<void> {
	const state = await GroupChatMemberModel.findOne(
		{ chatId: chat._id, userId: viewerId },
		{ silencedAt: 1 },
		{ session }
	).lean<{ silencedAt?: Date | null }>();
	const inGuild =
		chat.kind === "group" ||
		(await GuildMemberModel.exists({
			guildId: chat._id,
			userId: viewerId,
		}).session(session));
	if (!(state && inGuild)) {
		throw chatNotFound();
	}
	if (state.silencedAt) {
		throw silencedError();
	}
}

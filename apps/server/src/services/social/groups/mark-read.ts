// Marking a guild or group chat read (#1964), and who read a message. A
// member with read ticks off moves their own mark and nothing else: no row
// about the read is written and no other member hears of it.
import type { GroupMessageReads } from "@hype/contracts/group-chats";
import {
	BlockModel,
	GroupChatMemberModel,
	GroupMessageModel,
	GroupReadModel,
	type mongoose,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { type AuthorSummary, loadAuthors } from "../authors";
import { blockedIdsOf } from "../block-checks";
import { SocialError } from "../errors";
import { messageNotFound, notAllowed, type OpenChat, openChat } from "./access";
import { clearChatBells } from "./bells";
import { MESSAGE_FIELDS, type MessageRow, unreadIn, visibleTo } from "./shown";
import { signalChanged } from "./signals";
import {
	counts,
	partiesOf,
	type TickedMessage,
	ticksFor,
	ticksOnSince,
} from "./ticks";

type ObjectId = mongoose.Types.ObjectId;

/** Messages looked at for ticks that turned: older ones show on a refetch. */
const TURNED_MAX = 200;

const pairKey = (a: ObjectId, b: ObjectId) => `${a}:${b}`;

/** Who in the chat blocked whom, as pairs in both directions. */
async function blockedPairs(
	userIds: readonly ObjectId[],
	session: mongoose.ClientSession
): Promise<Set<string>> {
	const among = { $in: [...userIds] };
	const rows = await BlockModel.find(
		{ blockedId: among, blockerId: among },
		{ blockedId: 1, blockerId: 1 },
		{ session }
	).lean<{ blockedId: ObjectId; blockerId: ObjectId }[]>();
	return new Set(
		rows.flatMap((row) => [
			pairKey(row.blockedId, row.blockerId),
			pairKey(row.blockerId, row.blockedId),
		])
	);
}

/**
 * The senders of messages this read made "read by all": the reader was the
 * last who counts for them. Senders with ticks off are left out.
 */
async function sendersToTell(
	chat: OpenChat,
	readerId: ObjectId,
	range: { from: number; to: number },
	session: mongoose.ClientSession
): Promise<ObjectId[]> {
	const messages = await GroupMessageModel.find(
		{
			chatId: chat._id,
			removedAt: null,
			senderId: { $ne: readerId },
			seq: { $gt: range.from, $lte: range.to },
		},
		{ createdAt: 1, senderId: 1, seq: 1 },
		{ session }
	)
		.sort({ seq: -1 })
		.limit(TURNED_MAX)
		.lean<TickedMessage[]>();
	if (messages.length === 0) {
		return [];
	}
	const parties = await partiesOf(chat, session);
	const ids = parties.map((party) => party.userId);
	// One after the other: both read in the same transaction.
	const since = await ticksOnSince(ids, session);
	const blocks = await blockedPairs(ids, session);
	const tell = new Map<string, ObjectId>();
	for (const message of messages) {
		const sender = String(message.senderId);
		const from = since.get(sender);
		if (from === undefined || from > message.createdAt.getTime()) {
			continue;
		}
		const counting = parties.filter(
			(party) =>
				counts(party, message, since) &&
				!blocks.has(pairKey(party.userId, message.senderId))
		);
		if (
			counting.some((party) => party.userId.equals(readerId)) &&
			counting.every((party) => party.readSeq >= message.seq)
		) {
			tell.set(sender, message.senderId);
		}
	}
	return [...tell.values()];
}

/** Marks everything up to `seq` as read, never back. */
export async function markChatRead(
	viewerId: ObjectId,
	ref: string,
	seq: number
): Promise<void> {
	const chat = await openChat(viewerId, ref);
	const to = Math.min(seq, chat.seq);
	if (to > chat.me.readSeq) {
		await withTransaction(async (session) => {
			const now = new Date();
			const before = await GroupChatMemberModel.findOneAndUpdate(
				{
					chatId: chat._id,
					joinedAt: chat.me.joinedAt,
					readSeq: { $lt: to },
					userId: viewerId,
				},
				{ $set: { readAt: now, readSeq: to } },
				{ returnDocument: "before", session }
			).lean<{ readSeq: number }>();
			if (!before) {
				// Another tab was faster, or they left meanwhile.
				return;
			}
			const from = before.readSeq;
			const ticks = await ticksOnSince([viewerId], session);
			const told = ticks.has(String(viewerId))
				? await sendersToTell(chat, viewerId, { from, to }, session)
				: [];
			if (ticks.has(String(viewerId))) {
				await GroupReadModel.create(
					[
						{
							at: now,
							chatId: chat._id,
							fromSeq: from,
							toSeq: to,
							userId: viewerId,
						},
					],
					{ session }
				);
			}
			// The reader's other tabs, and whoever's ticks turned.
			await signalChanged(chat._id, [viewerId, ...told], session);
		});
	}
	const now = {
		...chat,
		me: { ...chat.me, readSeq: Math.max(to, chat.me.readSeq) },
	};
	if ((await unreadIn(now, viewerId, await blockedIdsOf(viewerId))) === 0) {
		await clearChatBells(chat, viewerId);
	}
}

/** Who read a message of the viewer's, the first reader first. */
export async function readsOf(
	viewerId: ObjectId,
	ref: string,
	messageId: string
): Promise<GroupMessageReads<AuthorSummary>> {
	const chat = await openChat(viewerId, ref);
	const message = await GroupMessageModel.findOne(
		{
			...visibleTo(chat, await blockedIdsOf(viewerId)),
			_id: messageId,
			removedAt: null,
		},
		MESSAGE_FIELDS
	).lean<MessageRow>();
	if (!message) {
		throw messageNotFound();
	}
	if (!message.senderId.equals(viewerId)) {
		throw notAllowed("You can only see who read your own messages.");
	}
	const ticks = await ticksFor(viewerId, chat);
	if (!ticks) {
		throw new SocialError(
			403,
			"READ_TICKS_OFF",
			"Turn on read ticks in your settings to see who read your messages."
		);
	}
	const readers = ticks
		.countingFor(message)
		.filter((party) => party.readSeq >= message.seq)
		.map((party) => party.userId);
	const [people, reads] = await Promise.all([
		loadAuthors(readers),
		GroupReadModel.find(
			{
				chatId: chat._id,
				fromSeq: { $lt: message.seq },
				toSeq: { $gte: message.seq },
				userId: { $in: readers },
			},
			{ at: 1, userId: 1 }
		)
			.sort({ at: 1 })
			.lean<{ at: Date; userId: ObjectId }[]>(),
	]);
	// The last row of a player is the one of this stay in the chat.
	const times = new Map(reads.map((row) => [String(row.userId), row.at]));
	return {
		items: readers
			.flatMap((id) => {
				const player = people.get(String(id));
				return player
					? [{ at: times.get(String(id))?.toISOString() ?? null, player }]
					: [];
			})
			// A time that is no longer kept goes last.
			.sort((a, b) => (a.at ?? "~").localeCompare(b.at ?? "~")),
	};
}

// The guild or group message behind a report (#1964): who may report one, and
// what staff read about it. As with a private message, a report is the only
// way staff see one, and it holds no more than its reporter could read.
import { GROUP_MESSAGE_REPORT_CONTEXT } from "@hype/contracts/group-chats-limits";
import { GroupMessageModel, mongoose } from "@hype/db";

import { blockedIdsOf } from "../../social/block-checks";
import { SocialError } from "../../social/errors";
import { type OpenChat, openChat } from "../../social/groups/access";
import {
	MESSAGE_FIELDS,
	type MessageRow,
	visibleTo,
} from "../../social/groups/shown";
import type { Actor } from "../tickets";
import { recordText } from "./message-record";

type Doc = Record<string, unknown>;

/** The message's chat as the reporter sees it, or null: they are not in it. */
async function chatOf(actor: Actor, doc: Doc): Promise<OpenChat | null> {
	const chatId = String(doc.chatId);
	const viewerId = new mongoose.Types.ObjectId(actor.userId);
	for (const ref of [chatId, "guild"]) {
		try {
			// biome-ignore lint/performance/noAwaitInLoops: the second only when the first is not theirs
			const chat = await openChat(viewerId, ref);
			if (String(chat._id) === chatId) {
				return chat;
			}
		} catch (error) {
			if (!(error instanceof SocialError && error.status === 404)) {
				throw error;
			}
		}
	}
	return null;
}

/**
 * Only a player who is in the chat now and can read the message may report
 * it. For anyone else, its sender and staff too, it does not exist.
 */
export async function mayReportGroupMessage(
	actor: Actor,
	doc: Doc
): Promise<boolean> {
	const message = doc as unknown as MessageRow;
	if (message.removedAt || String(message.senderId) === String(actor.userId)) {
		return false;
	}
	const chat = await chatOf(actor, doc);
	return chat !== null && message.seq > chat.me.sinceSeq;
}

/** What staff read above the reporter's own words. */
export async function groupMessageRecord(
	actor: Actor,
	doc: Doc
): Promise<string> {
	const message = doc as unknown as MessageRow;
	const chat = await chatOf(actor, doc);
	const near = chat
		? await nearby(chat, message.seq, await blockedIdsOf(actor.userId))
		: [];
	return await recordText(
		chat?.kind === "guild" ? "Guild chat message" : "Group message",
		message,
		near
	);
}

/** The messages just before and after that the reporter can read. */
async function nearby(
	chat: OpenChat,
	seq: number,
	blocked: Awaited<ReturnType<typeof blockedIdsOf>>
): Promise<MessageRow[]> {
	const pick = async (
		range: { above?: number; below?: number },
		sort: 1 | -1
	) =>
		await GroupMessageModel.find(
			{ ...visibleTo(chat, blocked, range), removedAt: null },
			MESSAGE_FIELDS
		)
			.sort({ seq: sort })
			.limit(GROUP_MESSAGE_REPORT_CONTEXT)
			.lean<MessageRow[]>();
	const [before, after] = await Promise.all([
		pick({ below: seq }, -1),
		pick({ above: seq }, 1),
	]);
	return [...before.reverse(), ...after];
}

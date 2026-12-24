// The private message behind a report (#249): who may report one, and what
// staff read about it. A report is the only way staff see a private message,
// and it holds the reported one with a few around it, never the conversation.
import { PRIVATE_MESSAGE_REPORT_CONTEXT } from "@hype/contracts/private-messages";
import { PrivateMessageModel } from "@hype/db";

import { loadUserSummaries } from "../../market/common";
import { pairOf } from "../../social/messages/access";
import { SITE_URL } from "../constants";
import type { ObjectIdType } from "../mongo";
import type { Actor } from "../tickets";

type Doc = Record<string, unknown>;

export interface RecordedMessage {
	_id: ObjectIdType;
	createdAt: Date;
	senderId: ObjectIdType;
	seq: number;
	text: string;
}

/** Characters of a message that was not reported itself. */
const CONTEXT_CHARS = 200;

/** Characters Markdown reads, out of names and messages players typed. */
const MARKDOWN = /[\\`*_[\]()<>#|~!]/g;
const SPACE = /\s+/g;
const typed = (text: string) =>
	text.replaceAll(SPACE, " ").replaceAll(MARKDOWN, "\\$&");

const short = (text: string) =>
	text.length > CONTEXT_CHARS ? `${text.slice(0, CONTEXT_CHARS)}...` : text;

/**
 * Only the player who got a message can report it. For anyone else, its
 * sender and staff too, it does not exist.
 */
export const mayReportMessage = (actor: Actor, doc: Doc): boolean =>
	String(doc.recipientId) === String(actor.userId);

/** The messages just before and after, oldest first, without the message. */
async function around(pair: string, seq: number): Promise<RecordedMessage[]> {
	return await PrivateMessageModel.find(
		{
			pair,
			seq: {
				$gte: seq - PRIVATE_MESSAGE_REPORT_CONTEXT,
				$lte: seq + PRIVATE_MESSAGE_REPORT_CONTEXT,
				$ne: seq,
			},
		},
		{ createdAt: 1, senderId: 1, seq: 1, text: 1 }
	)
		.sort({ seq: 1 })
		.lean<RecordedMessage[]>();
}

/** A reported message with the ones around it, as staff read it. */
export async function recordText(
	title: string,
	message: RecordedMessage,
	near: readonly RecordedMessage[]
): Promise<string> {
	const people = await loadUserSummaries(
		[message, ...near].map((row) => row.senderId)
	);
	const nameOf = (id: ObjectIdType) =>
		typed(people.get(String(id))?.name ?? "Unknown player");
	const line = (row: RecordedMessage) =>
		`- ${row.createdAt.toISOString()} ${nameOf(row.senderId)}: ${typed(short(row.text))}`;
	const list = (heading: string, rows: RecordedMessage[]) =>
		rows.length > 0 ? [`${heading}\n${rows.map(line).join("\n")}`] : [];
	const sender = people.get(String(message.senderId));
	return [
		`**${title}** from ${
			sender
				? `[${typed(sender.name)}](${SITE_URL}/u/${sender.steamId}) (${sender.steamId})`
				: "an unknown player"
		}, sent ${message.createdAt.toISOString()}`,
		`> ${typed(message.text)}`,
		...list(
			"Just before:",
			near.filter((row) => row.seq < message.seq)
		),
		...list(
			"Just after:",
			near.filter((row) => row.seq > message.seq)
		),
	].join("\n\n");
}

/** What staff read above the reporter's own words. */
export async function messageRecord(doc: Doc): Promise<string> {
	const message = doc as unknown as RecordedMessage & {
		recipientId: ObjectIdType;
	};
	return await recordText(
		"Private message",
		message,
		await around(pairOf(message.senderId, message.recipientId), message.seq)
	);
}

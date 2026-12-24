// Domain contract: private messages in game (#1967), part of the players-chat
// domain (ARCHITECTURE.md §15.2), for `!dm` and `!r`.
//
// The same conversations, rules and limits as titan.tf/messages (#249). The
// game server's token acts for a player who is on it (private read rule: the
// server may read private data and the player has a session on it).
// - `GET /players/:steamId64/messages` lists the player's conversations;
// - `GET /players/:steamId64/messages/find` finds whom a typed name means;
// - `GET /players/:steamId64/messages/:partnerId` reads one conversation;
// - `POST /players/:steamId64/messages/:partnerId/read` marks it read;
// - `POST /players/:steamId64/messages/:partnerId/send/:id` writes in it;
// - `GET /private-messages` hands the server new messages of its players.
import { z } from "zod";

import { ObjectIdString, SteamId64, UnixSeconds } from "../common";
import { LongPollCursor, LongPollHeld, LongPollWait } from "../long-poll";

/** Longest text, as on the website (`PRIVATE_MESSAGE_MAX`). */
export const GAME_MESSAGE_MAX = 1000;
/** Bytes of a message a chat line carries; `!dm` has the rest. */
export const GAME_MESSAGE_LINE_BYTES = 600;

const Seq = z.number().int().positive();

/** `GET /players/:steamId64/messages` */
export const GameMessagesQuery = z.object({
	/** `nextCursor` of the page before. */
	cursor: z.string().max(200).optional(),
	limit: z.coerce.number().int().min(1).max(10).default(5),
});
export type GameMessagesQuery = z.infer<typeof GameMessagesQuery>;

/** One conversation: the other player and the latest message. */
export const GameMessagesItem = z.object({
	at: UnixSeconds,
	/** The player wrote the latest message. */
	mine: z.boolean(),
	name: z.string(),
	steamId: SteamId64,
	/** The start of the latest message, on one line. */
	text: z.string(),
	unread: z.number().int().min(0),
});
export type GameMessagesItem = z.infer<typeof GameMessagesItem>;

export const GameMessagesResponse = z.object({
	/** "Show private messages in game" of the player. */
	inGame: z.boolean(),
	/** The latest message first. */
	items: z.array(GameMessagesItem),
	nextCursor: z.string().nullable(),
	/** Every unread message of the player, over all conversations. */
	unread: z.number().int().min(0),
});
export type GameMessagesResponse = z.infer<typeof GameMessagesResponse>;

/** `GET /players/:steamId64/messages/find` */
export const GameMessageFindQuery = z.object({
	/** A name, a part of one, or a SteamID in any of its forms. */
	q: z.string().trim().min(1).max(64),
});
export type GameMessageFindQuery = z.infer<typeof GameMessageFindQuery>;

export const GameMessageFindResponse = z.object({
	/** Players it may mean, the likeliest first. */
	items: z.array(z.object({ name: z.string(), steamId: SteamId64 })),
	/** The only player it can mean, or null: then the writer picks one. */
	match: SteamId64.nullable(),
});
export type GameMessageFindResponse = z.infer<typeof GameMessageFindResponse>;

/** `GET /players/:steamId64/messages/:partnerId` */
export const GameConversationQuery = z.object({
	/** Only messages with a lower `seq`: `nextBefore` of the page before. */
	before: z.coerce.number().int().positive().optional(),
	limit: z.coerce.number().int().min(1).max(10).default(5),
});
export type GameConversationQuery = z.infer<typeof GameConversationQuery>;

export const GameConversationResponse = z.object({
	/** Newest first. */
	items: z.array(
		z.object({
			at: UnixSeconds,
			mine: z.boolean(),
			seq: Seq,
			/** The whole text, on one line. */
			text: z.string(),
		})
	),
	name: z.string(),
	nextBefore: Seq.nullable(),
	steamId: SteamId64,
	/** Why the player cannot write here now, in words ("" when they can). */
	stop: z.string(),
	unread: z.number().int().min(0),
});
export type GameConversationResponse = z.infer<typeof GameConversationResponse>;

/** Everything up to this message was on the player's screen. */
export const GameMessageReadBody = z.object({ seq: Seq });
export type GameMessageReadBody = z.infer<typeof GameMessageReadBody>;

export const GameMessageReadResult = z.object({
	/** Messages of this conversation still unread. */
	unread: z.number().int().min(0),
});
export type GameMessageReadResult = z.infer<typeof GameMessageReadResult>;

/**
 * `:id` in the path is a UUID the plugin makes for each line a player types.
 * A retry keeps it, so a line is never stored twice.
 */
export const GameMessageSendBody = z.object({
	/**
	 * The newest message of the other player the writer has seen in this
	 * conversation (0: none). An answer marks up to there as read.
	 */
	seen: z.number().int().min(0).default(0),
	text: z.string().trim().min(1).max(GAME_MESSAGE_MAX),
});
export type GameMessageSendBody = z.infer<typeof GameMessageSendBody>;

export const GameMessageSendResult = z.object({
	/** Why it was refused, in words for the writer ("" when sent). */
	message: z.string(),
	/** The other player's name ("" when there is no such player). */
	name: z.string(),
	/** `refused`: nothing was stored. */
	status: z.enum(["sent", "refused"]),
});
export type GameMessageSendResult = z.infer<typeof GameMessageSendResult>;

/** `GET /private-messages`, a long poll. */
export const GameMessagePollQuery = z.object({
	/** `cursor` of the answer before. Without one the call only gets a cursor. */
	after: LongPollCursor.optional(),
	wait: LongPollWait,
});
export type GameMessagePollQuery = z.infer<typeof GameMessagePollQuery>;

/** A new message for a player on the calling server. */
export const GameMessagePollItem = z.object({
	at: UnixSeconds,
	/** A message can be in more than one answer: show each id once. */
	id: ObjectIdString,
	/** `text` is cut; the rest is in the conversation. */
	more: z.boolean(),
	/** Who wrote it. */
	name: z.string(),
	seq: Seq,
	steamId: SteamId64,
	text: z.string(),
	/** Who receives it, the only player who may see it. */
	to: SteamId64,
});
export type GameMessagePollItem = z.infer<typeof GameMessagePollItem>;

export const GameMessagePollResponse = z.object({
	cursor: LongPollCursor,
	/** Oldest first. */
	items: z.array(GameMessagePollItem),
	wait: LongPollHeld,
});
export type GameMessagePollResponse = z.infer<typeof GameMessagePollResponse>;

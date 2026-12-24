/**
 * Private messages between two players (#249): request and response shapes of
 * `/api/social/messages`. A conversation has no public id of its own: it is
 * always "me and the player with this SteamID", so nobody can ask for one
 * they are not in.
 */
import { z } from "zod";

/** Characters in one message. */
export const PRIVATE_MESSAGE_MAX = 1000;

/** Messages one player can send in a minute. */
export const PRIVATE_MESSAGES_PER_MINUTE = 20;

/** Players somebody may write to for the first time in an hour. */
export const NEW_CONVERSATIONS_PER_HOUR = 10;

/** Conversations per page of the inbox. */
export const CONVERSATION_PAGE = 30;

/** Messages per page of a conversation. */
export const PRIVATE_MESSAGE_PAGE = 40;

/** Messages shown to staff before and after a reported one. */
export const PRIVATE_MESSAGE_REPORT_CONTEXT = 3;

/** Who may send a player private messages (setting `privateMessages`). */
export const PRIVATE_MESSAGE_AUDIENCES = [
	"everyone",
	"friends",
	"nobody",
] as const;
export type PrivateMessageAudience = (typeof PRIVATE_MESSAGE_AUDIENCES)[number];

/**
 * What stops the viewer from writing to a player. `blocked`: that player
 * blocked them. `blocking`: they blocked that player. `friends_only` and
 * `nobody`: that player's setting.
 */
export const PRIVATE_MESSAGE_STOPS = [
	"blocked",
	"blocking",
	"friends_only",
	"nobody",
] as const;
export type PrivateMessageStop = (typeof PRIVATE_MESSAGE_STOPS)[number];

/** The other player's card, as on every social list. */
const playerSchema = z.looseObject({
	name: z.string(),
	steamId: z.string(),
});

export const privateMessageSchema = z.object({
	at: z.string(),
	id: z.string(),
	/** The viewer sent it. */
	mine: z.boolean(),
	/** Place in the conversation: 1 for the first message, without gaps. */
	seq: z.number().int().positive(),
	text: z.string(),
});
export type PrivateMessage = z.infer<typeof privateMessageSchema>;

export const conversationRowSchema = z.object({
	last: privateMessageSchema,
	player: playerSchema,
	unread: z.number().int().nonnegative(),
});

export const conversationPageSchema = z.object({
	items: z.array(conversationRowSchema),
	nextCursor: z.string().nullable(),
});

/** One inbox row with the site's own player card. */
export interface ConversationRow<Player>
	extends Omit<z.infer<typeof conversationRowSchema>, "player"> {
	player: Player;
}
export interface ConversationPage<Player>
	extends Omit<z.infer<typeof conversationPageSchema>, "items"> {
	items: ConversationRow<Player>[];
}

/**
 * A page of one conversation, newest message first. `before` in the query is
 * the `seq` to read below; `nextBefore` is its next value.
 */
export const conversationSchema = z.object({
	items: z.array(privateMessageSchema),
	nextBefore: z.number().int().positive().nullable(),
	player: playerSchema,
	/** The viewer's own setting stops this player from answering. */
	replyStop: z.enum(["friends_only", "nobody"]).nullable(),
	/** Why the viewer cannot write here now, or null when they can. */
	stop: z.enum(PRIVATE_MESSAGE_STOPS).nullable(),
	unread: z.number().int().nonnegative(),
});
export interface Conversation<Player>
	extends Omit<z.infer<typeof conversationSchema>, "player"> {
	player: Player;
}

export const sendPrivateMessageSchema = z.object({
	text: z.string().trim().min(1).max(PRIVATE_MESSAGE_MAX),
});
export type SendPrivateMessageInput = z.infer<typeof sendPrivateMessageSchema>;

/** Everything up to and including this message was seen. */
export const readPrivateMessagesSchema = z.object({
	seq: z.number().int().positive(),
});

export const privateMessagesReadSchema = z.object({
	unread: z.number().int().nonnegative(),
});
export type PrivateMessagesRead = z.infer<typeof privateMessagesReadSchema>;

// Private messages between two players (#249). Every route is about "me and
// this player": there is no id of a conversation to ask for, so a third
// player or a member of staff has no way into one.
//
//   GET  /messages                 user  my inbox, latest message first
//   GET  /messages/:steamId        user  my conversation with a player, newest first
//   POST /messages/:steamId        user  send (Idempotency-Key)
//   PUT  /messages/:steamId/read   user  seen up to this message
import {
	CONVERSATION_PAGE,
	conversationPageSchema,
	conversationSchema,
	NEW_CONVERSATIONS_PER_HOUR,
	PRIVATE_MESSAGE_PAGE,
	PRIVATE_MESSAGES_PER_MINUTE,
	privateMessagesReadSchema,
	readPrivateMessagesSchema,
	sendPrivateMessageSchema,
	sentPrivateMessageSchema,
} from "@hype/contracts/private-messages";
import { mongoose } from "@hype/db";
import { MAX_LIMIT } from "@hype/db/lib/pagination";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppContext,
	type AppEnv,
	currentUser,
	HttpError,
	rateLimit,
	requireUser,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { hitMongo } from "../../lib/rate-limit";
import { describe } from "../../lib/route-meta";
import {
	listConversations,
	markConversationRead,
	readConversation,
} from "../../services/social/messages/read";
import {
	hasConversation,
	partnerBySteamId,
	sendPrivateMessage,
} from "../../services/social/messages/send";
import { assertNotBanned } from "../chat/context";

const steamIdParam = z.object({
	steamId: z.string().regex(/^\d{17}$/u, "Invalid SteamID64"),
});

const limitOf = (fallback: number) =>
	z.coerce.number().int().min(1).max(MAX_LIMIT).default(fallback);

const inboxQuery = z.object({
	cursor: z.string().max(512).optional(),
	limit: limitOf(CONVERSATION_PAGE),
});

const conversationQuery = z.object({
	/** Only messages with a lower `seq`: the `nextBefore` of the last page. */
	before: z.coerce.number().int().positive().optional(),
	limit: limitOf(PRIVATE_MESSAGE_PAGE),
});

const sendLimit = rateLimit({
	key: "social.message.send",
	max: PRIVATE_MESSAGES_PER_MINUTE,
	windowMs: 60_000,
});

const readLimit = rateLimit({
	key: "social.message.read",
	max: 120,
	windowMs: 60_000,
});

const HOUR_MS = 60 * 60 * 1000;

const viewerId = (c: AppContext) =>
	new mongoose.Types.ObjectId(currentUser(c).id);

/** Writing to many strangers in a row is spam; an answer never counts. */
async function limitNewConversations(
	userId: mongoose.Types.ObjectId,
	partnerId: mongoose.Types.ObjectId
): Promise<void> {
	if (await hasConversation(userId, partnerId)) {
		return;
	}
	const { count } = await hitMongo(`social.message.new:u:${userId}`, HOUR_MS);
	if (count > NEW_CONVERSATIONS_PER_HOUR) {
		throw new HttpError(
			429,
			"RATE_LIMITED",
			"You wrote to many new players. Try again in an hour."
		);
	}
}

const NOT_FOUND = { code: "PLAYER_NOT_FOUND", status: 404 } as const;
const SELF = { code: "CANNOT_MESSAGE_SELF", status: 400 } as const;

export const messageRoutes = new Hono<AppEnv>()
	.get(
		"/",
		describe({
			response: conversationPageSchema,
			summary: "Your private conversations, the latest message first",
			tags: ["social"],
		}),
		requireUser,
		validate("query", inboxQuery),
		async (c) =>
			c.json(await listConversations(viewerId(c), c.req.valid("query")))
	)
	.get(
		"/:steamId",
		describe({
			errors: [NOT_FOUND, SELF],
			response: conversationSchema,
			summary:
				"Your private messages with a player, newest first, and whether you can write",
			tags: ["social"],
		}),
		requireUser,
		validate("param", steamIdParam),
		validate("query", conversationQuery),
		async (c) =>
			c.json(
				await readConversation(
					viewerId(c),
					c.req.valid("param").steamId,
					c.req.valid("query")
				)
			)
	)
	.post(
		"/:steamId",
		describe({
			errors: [
				NOT_FOUND,
				SELF,
				{ code: "BLOCKED", status: 403 },
				{ code: "MESSAGES_FRIENDS_ONLY", status: 403 },
				{ code: "MESSAGES_OFF", status: 403 },
			],
			response: sentPrivateMessageSchema,
			summary: "Send a player a private message",
			tags: ["social"],
		}),
		requireUser,
		sendLimit,
		idempotent(),
		validate("param", steamIdParam),
		validate("json", sendPrivateMessageSchema),
		async (c) => {
			assertNotBanned(c);
			const me = viewerId(c);
			const { mentions, text } = c.req.valid("json");
			const { userId } = await partnerBySteamId(
				me,
				c.req.valid("param").steamId
			);
			await limitNewConversations(me, userId);
			return c.json(await sendPrivateMessage(me, userId, text, mentions));
		}
	)
	.put(
		"/:steamId/read",
		describe({
			errors: [NOT_FOUND, SELF],
			response: privateMessagesReadSchema,
			summary: "Mark your private messages with a player as read",
			tags: ["social"],
		}),
		requireUser,
		readLimit,
		idempotent(),
		validate("param", steamIdParam),
		validate("json", readPrivateMessagesSchema),
		async (c) =>
			c.json(
				await markConversationRead(
					viewerId(c),
					c.req.valid("param").steamId,
					c.req.valid("json").seq
				)
			)
	);

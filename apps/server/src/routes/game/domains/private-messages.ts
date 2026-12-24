// Game routes of private messages in game (#1967, players-chat domain,
// docs/game/ARCHITECTURE.md §15.2), mounted by ./players-chat.ts behind the
// Bearer server-token middleware.
//
//   GET  /players/:steamId64/messages                       conversations of a present player
//   GET  /players/:steamId64/messages/find                  ?q: whom a typed name means
//   GET  /players/:steamId64/messages/:partnerId            one conversation
//   POST /players/:steamId64/messages/:partnerId/read       { seq }: seen up to this message
//   POST /players/:steamId64/messages/:partnerId/send/:id   { text, seen }: one typed line, once
//   GET  /private-messages                                  ?after&wait (long poll): new messages
//                                                           for the players on this server
//
// Private-read rule: the server may read private data and the player has a
// session on it. Texts and names are never logged here.
import {
	GameConversationQuery,
	GameConversationResponse,
	GameMessageFindQuery,
	GameMessageFindResponse,
	GameMessagePollQuery,
	GameMessagePollResponse,
	GameMessageReadBody,
	GameMessageReadResult,
	GameMessageSendBody,
	GameMessageSendResult,
	GameMessagesQuery,
	GameMessagesResponse,
	SteamId64,
} from "@hype/game-contract";
import { Hono } from "hono";
import { z } from "zod";

import { HttpError, rateLimit, validate } from "../../../lib/http";
import { idempotent } from "../../../lib/idempotency";
import { describe } from "../../../lib/route-meta";
import { privateReadsAllowed } from "../../../services/game/core/presence";
import {
	listGameMessages,
	readGameConversation,
	readGameMessages,
	sendGameMessage,
} from "../../../services/game/players-chat/private-messages/conversations";
import { holdPrivateMessages } from "../../../services/game/players-chat/private-messages/deliver";
import { findMessagePlayers } from "../../../services/game/players-chat/private-messages/find";
import { liveFeedState } from "../../../services/live/runtime";
import {
	type GameEnv,
	gameServer,
	LONG_POLLS_PER_SERVER,
	longPollSlots,
	perServerLimit,
} from "../auth";
import { assertPrivateRead } from "../private-reads";

const playerParam = validate("param", z.object({ steamId64: SteamId64 }));
const partnerParam = validate(
	"param",
	z.object({ partnerId: SteamId64, steamId64: SteamId64 })
);
const lineParam = validate(
	"param",
	z.object({ id: z.uuid(), partnerId: SteamId64, steamId64: SteamId64 })
);

const NOT_FOUND = { code: "PLAYER_NOT_FOUND", status: 404 } as const;
const SELF = { code: "CANNOT_MESSAGE_SELF", status: 400 } as const;

const findLimit = rateLimit({
	by: (c) => `p:${c.req.param("steamId64") ?? ""}`,
	key: "game.messages.find",
	max: 30,
	store: "memory",
	windowMs: 60_000,
});

export const privateMessagesGameRoutes = new Hono<GameEnv>()
	.get(
		"/private-messages",
		describe({
			description:
				"With `?wait=<seconds>` the call is held until somebody writes to a player on this server, or for `wait` seconds. A message stays unread until the player opens or answers it, and can be in two answers: show each id once.",
			response: GameMessagePollResponse,
			summary: "New private messages of the players on this server (long-poll)",
		}),
		perServerLimit("game.messages.poll", 240),
		longPollSlots("private-messages", LONG_POLLS_PER_SERVER),
		validate("query", GameMessagePollQuery),
		async (c) => {
			const server = gameServer(c);
			if (!privateReadsAllowed(server)) {
				throw new HttpError(
					403,
					"FORBIDDEN_CAPABILITY",
					"This server may not read private player data."
				);
			}
			const { after, wait } = c.req.valid("query");
			c.header("cache-control", "no-store");
			return c.json(
				await holdPrivateMessages(server._id, after, {
					live: () => liveFeedState() === "live",
					signal: c.req.raw.signal,
					wait,
				})
			);
		}
	)
	.get(
		"/players/:steamId64/messages",
		describe({
			response: GameMessagesResponse,
			summary: "Private conversations of a player present on this server",
		}),
		perServerLimit("game.messages.list", 240),
		playerParam,
		validate("query", GameMessagesQuery),
		async (c) => {
			const { steamId64 } = c.req.valid("param");
			await assertPrivateRead(c, steamId64);
			c.header("cache-control", "no-store");
			return c.json(await listGameMessages(steamId64, c.req.valid("query")));
		}
	)
	.get(
		"/players/:steamId64/messages/find",
		describe({
			response: GameMessageFindResponse,
			summary: "Whom a name typed after !dm means",
		}),
		perServerLimit("game.messages.find", 120),
		findLimit,
		playerParam,
		validate("query", GameMessageFindQuery),
		async (c) => {
			const { steamId64 } = c.req.valid("param");
			await assertPrivateRead(c, steamId64);
			c.header("cache-control", "no-store");
			return c.json(
				await findMessagePlayers(steamId64, c.req.valid("query").q)
			);
		}
	)
	.get(
		"/players/:steamId64/messages/:partnerId",
		describe({
			errors: [NOT_FOUND, SELF],
			response: GameConversationResponse,
			summary: "A private conversation of a player present on this server",
		}),
		perServerLimit("game.messages.read", 240),
		partnerParam,
		validate("query", GameConversationQuery),
		async (c) => {
			const { partnerId, steamId64 } = c.req.valid("param");
			await assertPrivateRead(c, steamId64);
			c.header("cache-control", "no-store");
			return c.json(
				await readGameConversation(steamId64, partnerId, c.req.valid("query"))
			);
		}
	)
	.post(
		"/players/:steamId64/messages/:partnerId/read",
		describe({
			errors: [NOT_FOUND, SELF],
			response: GameMessageReadResult,
			summary: "Mark a private conversation of a present player read",
		}),
		perServerLimit("game.messages.mark", 240),
		partnerParam,
		validate("json", GameMessageReadBody),
		async (c) => {
			const { partnerId, steamId64 } = c.req.valid("param");
			await assertPrivateRead(c, steamId64);
			return c.json(
				await readGameMessages(steamId64, partnerId, c.req.valid("json").seq)
			);
		}
	)
	.post(
		"/players/:steamId64/messages/:partnerId/send/:id",
		describe({
			description:
				"`:id` is a UUID for the typed line and works as the Idempotency-Key: a retry with it never stores the line twice. A refusal (blocked, friends only, muted, too many) is a 200 with `status: refused` and its reason in words.",
			response: GameMessageSendResult,
			summary: "Send a private message a present player typed in game",
		}),
		perServerLimit("game.messages.send", 240),
		idempotent({
			key: (c) => c.req.param("id"),
			subject: (c) => `p:${c.req.param("steamId64")}`,
		}),
		lineParam,
		validate("json", GameMessageSendBody),
		async (c) => {
			const { partnerId, steamId64 } = c.req.valid("param");
			await assertPrivateRead(c, steamId64);
			return c.json(
				await sendGameMessage(steamId64, partnerId, c.req.valid("json"))
			);
		}
	);

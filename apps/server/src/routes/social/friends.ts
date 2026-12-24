// Friends list and friend requests (#149). Friends are two players who follow
// each other; a request is a follow that asks for a follow back.
//
//   GET    /friends/requests?kind=received|sent  user    my own open requests
//   GET    /friends/:steamId                     public  a player's friends (their privacy setting applies)
//   GET    /friends/:steamId/status              user    friends, sent, received or none
//   PUT    /friends/:steamId/request             user    ask (follows them); friends at once if they follow me
//   DELETE /friends/:steamId/request             user    take my request back (I keep following)
//   POST   /friends/:steamId/accept              user    follow back
//   POST   /friends/:steamId/decline             user    hide their request; they are not told
//   DELETE /friends/:steamId                     user    unfollow a friend
import {
	FRIEND_LIST_PAGE,
	FRIEND_REQUEST_KINDS,
	friendListPageSchema,
	friendStatusSchema,
} from "@hype/contracts/friend-requests";
import { mongoose } from "@hype/db";
import { MAX_LIMIT } from "@hype/db/lib/pagination";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	currentUser,
	rateLimit,
	requireUser,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import {
	listFriendRequests,
	listFriends,
} from "../../services/social/friend-lists";
import {
	acceptFriend,
	cancelFriendRequest,
	declineFriend,
	friendStatus,
	removeFriend,
	requestFriend,
} from "../../services/social/friend-requests";
import { viewerOf } from "./context";

const steamIdParam = z.object({
	steamId: z.string().regex(/^\d{17}$/u, "Invalid SteamID64"),
});

const listQuery = z.object({
	cursor: z.string().max(512).optional(),
	limit: z.coerce
		.number()
		.int()
		.min(1)
		.max(MAX_LIMIT)
		.default(FRIEND_LIST_PAGE),
});

const requestsQuery = listQuery.extend({
	kind: z.enum(FRIEND_REQUEST_KINDS).default("received"),
});

/** Asking is the write that reaches another player: tighter than the rest. */
const askLimit = rateLimit({
	key: "social.friend.request",
	max: 10,
	windowMs: 60_000,
});

const writeLimit = rateLimit({
	key: "social.friend.write",
	max: 30,
	windowMs: 60_000,
});

const viewerId = (c: Parameters<typeof currentUser>[0]) =>
	new mongoose.Types.ObjectId(currentUser(c).id);

const NOT_FOUND = { code: "PLAYER_NOT_FOUND", status: 404 } as const;
const SELF = { code: "CANNOT_FRIEND_SELF", status: 400 } as const;
const BLOCKED = { code: "BLOCKED", status: 403 } as const;
const LIMIT = { code: "FOLLOW_LIMIT", status: 409 } as const;

export const friendRoutes = new Hono<AppEnv>()
	.get(
		"/requests",
		describe({
			response: friendListPageSchema,
			summary: "Your open friend requests, received or sent, newest first",
			tags: ["social"],
		}),
		requireUser,
		validate("query", requestsQuery),
		async (c) => {
			const { kind, ...page } = c.req.valid("query");
			const user = currentUser(c);
			return c.json(
				await listFriendRequests(kind, page, {
					id: user.id,
					name: user.name,
					role: user.role,
					userId: viewerId(c),
				})
			);
		}
	)
	.get(
		"/:steamId/status",
		describe({
			errors: [NOT_FOUND],
			response: friendStatusSchema,
			summary:
				"Whether you and a player are friends, or which request is open between you",
			tags: ["social"],
		}),
		requireUser,
		validate("param", steamIdParam),
		async (c) =>
			c.json(await friendStatus(viewerId(c), c.req.valid("param").steamId))
	)
	.get(
		"/:steamId",
		describe({
			errors: [
				{ code: "NOT_FOUND", status: 404 },
				{ code: "FORBIDDEN", status: 403 },
			],
			response: friendListPageSchema,
			summary:
				"A player's friends (players who follow each other), newest friendship first",
			tags: ["social"],
		}),
		validate("param", steamIdParam),
		validate("query", listQuery),
		async (c) =>
			c.json(
				await listFriends(
					c.req.valid("param").steamId,
					c.req.valid("query"),
					viewerOf(c)
				)
			)
	)
	.put(
		"/:steamId/request",
		describe({
			errors: [NOT_FOUND, SELF, BLOCKED, LIMIT],
			response: friendStatusSchema,
			summary:
				"Send a friend request: follows the player and asks them to follow back",
			tags: ["social"],
		}),
		requireUser,
		askLimit,
		idempotent(),
		validate("param", steamIdParam),
		async (c) =>
			c.json(await requestFriend(viewerId(c), c.req.valid("param").steamId))
	)
	.delete(
		"/:steamId/request",
		describe({
			errors: [NOT_FOUND, SELF],
			response: friendStatusSchema,
			summary: "Cancel your friend request; you keep following the player",
			tags: ["social"],
		}),
		requireUser,
		writeLimit,
		idempotent(),
		validate("param", steamIdParam),
		async (c) =>
			c.json(
				await cancelFriendRequest(viewerId(c), c.req.valid("param").steamId)
			)
	)
	.post(
		"/:steamId/accept",
		describe({
			errors: [
				NOT_FOUND,
				SELF,
				BLOCKED,
				LIMIT,
				{ code: "NO_FRIEND_REQUEST", status: 409 },
			],
			response: friendStatusSchema,
			summary: "Accept a friend request by following the player back",
			tags: ["social"],
		}),
		requireUser,
		writeLimit,
		idempotent(),
		validate("param", steamIdParam),
		async (c) =>
			c.json(await acceptFriend(viewerId(c), c.req.valid("param").steamId))
	)
	.post(
		"/:steamId/decline",
		describe({
			errors: [NOT_FOUND, SELF],
			response: friendStatusSchema,
			summary: "Decline a friend request; the player is not told",
			tags: ["social"],
		}),
		requireUser,
		writeLimit,
		idempotent(),
		validate("param", steamIdParam),
		async (c) =>
			c.json(await declineFriend(viewerId(c), c.req.valid("param").steamId))
	)
	.delete(
		"/:steamId",
		describe({
			errors: [NOT_FOUND, SELF],
			response: friendStatusSchema,
			summary:
				"Remove a friend: you stop following the player, who keeps following you",
			tags: ["social"],
		}),
		requireUser,
		writeLimit,
		idempotent(),
		validate("param", steamIdParam),
		async (c) =>
			c.json(await removeFriend(viewerId(c), c.req.valid("param").steamId))
	);

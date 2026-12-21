// Blocking other players (#216). A block hides the blocked player's posts,
// comments and chat lines from you, and stops them following, replying to,
// mentioning, gifting or sending trade offers to you.
//
//   GET /blocks                          user    my block list (settings), newest first
//   GET /blocks/:steamId                 user    did I block them
//   PUT /blocks/:steamId { blocked }     user    block or unblock (explicit state)
import {
	BLOCK_LIST_PAGE,
	blockBodySchema,
	blockListPageSchema,
	blockStatusSchema,
} from "@hype/contracts/blocks";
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
import { describe } from "../../lib/route-meta";
import {
	blockStatus,
	listBlocks,
	setBlock,
} from "../../services/social/blocks";

const steamIdParam = z.object({
	steamId: z.string().regex(/^\d{17}$/u, "Invalid SteamID64"),
});

const listQuery = z.object({
	cursor: z.string().max(512).optional(),
	limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(BLOCK_LIST_PAGE),
});

const blockLimit = rateLimit({
	key: "social.block",
	max: 30,
	windowMs: 60_000,
});

const viewerId = (c: Parameters<typeof currentUser>[0]) =>
	new mongoose.Types.ObjectId(currentUser(c).id);

export const blockRoutes = new Hono<AppEnv>()
	.get(
		"/",
		describe({
			response: blockListPageSchema,
			summary: "The players you blocked, newest first",
			tags: ["social"],
		}),
		requireUser,
		validate("query", listQuery),
		async (c) => c.json(await listBlocks(viewerId(c), c.req.valid("query")))
	)
	.get(
		"/:steamId",
		describe({
			errors: [{ code: "PLAYER_NOT_FOUND", status: 404 }],
			response: blockStatusSchema,
			summary: "Whether you blocked a player",
			tags: ["social"],
		}),
		requireUser,
		validate("param", steamIdParam),
		async (c) =>
			c.json(await blockStatus(viewerId(c), c.req.valid("param").steamId))
	)
	.put(
		"/:steamId",
		describe({
			errors: [
				{ code: "PLAYER_NOT_FOUND", status: 404 },
				{ code: "CANNOT_BLOCK_SELF", status: 400 },
				{ code: "BLOCK_LIMIT", status: 409 },
			],
			response: blockStatusSchema,
			summary: "Block or unblock a player (explicit state, safe to retry)",
			tags: ["social"],
		}),
		requireUser,
		blockLimit,
		validate("param", steamIdParam),
		validate("json", blockBodySchema),
		async (c) =>
			c.json(
				await setBlock(
					viewerId(c),
					c.req.valid("param").steamId,
					c.req.valid("json").blocked
				)
			)
	);

// PUT /comments/:id/reactions (#1235): an emote reaction on a forum reply, by
// the rules of a thread's own. Mounted on /api/forum next to ../forum.ts.
import type { ToggleReactionResponse } from "@hype/contracts/forum";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	currentUser,
	objectId,
	rateLimit,
	requireUser,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { setReplyReaction } from "../../services/forum/reactions";
import { idParam } from "./shared";

const reactionsSchema = z.object({
	reacted: z.boolean(),
	reactions: z.array(
		z.object({
			count: z.number(),
			emote: z.object({
				id: z.string(),
				image: z.string(),
				mine: z.boolean(),
				name: z.string(),
			}),
			mine: z.boolean(),
			reactors: z.array(z.string()),
		})
	),
	reward: z
		.object({
			gems: z.number(),
			kind: z.enum(["forumThread", "forumComment", "forumReact"]),
		})
		.nullable(),
});

export const forumCommentReactionRoutes = new Hono<AppEnv>().put(
	"/comments/:id/reactions",
	describe({
		errors: [
			{ code: "INVALID_EMOTE", status: 400 },
			{ code: "THREAD_ARCHIVED", status: 403 },
			{ code: "THREAD_LOCKED", status: 403 },
			{ code: "COMMENT_NOT_FOUND", status: 404 },
			{ code: "THREAD_NOT_FOUND", status: 404 },
		],
		response: reactionsSchema,
		summary:
			"Set an emote reaction on a reply on or off (adding pays the daily react reward); retry-safe",
		tags: ["forum"],
	}),
	requireUser,
	// One limit for threads and replies.
	rateLimit({ key: "forum.react", max: 30, windowMs: 60_000 }),
	idempotent({ required: false }),
	validate("param", idParam),
	validate("json", z.object({ emoteId: objectId, reacted: z.boolean() })),
	async (c) => {
		const user = currentUser(c);
		const { emoteId, reacted } = c.req.valid("json");
		const result: ToggleReactionResponse = await setReplyReaction(
			{ id: user.id, name: c.get("profile")?.name || user.name },
			c.req.valid("param").id,
			emoteId,
			reacted
		);
		return c.json(result);
	}
);

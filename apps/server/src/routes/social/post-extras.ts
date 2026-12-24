// What a player does with an activity post besides liking and answering it.
// Mounted at /api/social by ../social.ts.
//
// POST  /posts/:id/poll/vote   { optionId } → the poll with its results (#354)
// POST  /posts/:id/highlight   { gems } → the author pays for a highlight (#345)
//
// Staff take a highlight away in ./staff.
import {
	highlightBodySchema,
	highlightResponseSchema,
	pollViewSchema,
} from "@hype/contracts/post-extras";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	objectId,
	rateLimit,
	requireUser,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { highlightPost } from "../../services/social/highlight";
import { votePostPoll } from "../../services/social/post-polls";
import { actorOf } from "./context";

const TAGS = ["social"];

const idParam = z.object({ id: objectId });

export const postExtraRoutes = new Hono<AppEnv>()
	.post(
		"/posts/:id/poll/vote",
		describe({
			errors: [
				{ code: "INVALID_OPTION", status: 400 },
				{ code: "POLL_EXPIRED", status: 400 },
				{ code: "FORBIDDEN", status: 403 },
				{ code: "NOT_FOUND", status: 404 },
				{ code: "NO_POLL", status: 404 },
				{ code: "ALREADY_VOTED", status: 409 },
			],
			response: pollViewSchema,
			summary: "Vote on the post's poll (once)",
			tags: TAGS,
		}),
		requireUser,
		rateLimit({ key: "social.vote", max: 20, windowMs: 60_000 }),
		idempotent(),
		validate("param", idParam),
		validate("json", z.object({ optionId: objectId })),
		async (c) =>
			c.json(
				await votePostPoll(
					actorOf(c),
					c.req.valid("param").id,
					c.req.valid("json").optionId
				)
			)
	)
	.post(
		"/posts/:id/highlight",
		describe({
			errors: [
				{ code: "INSUFFICIENT_FUNDS", status: 400 },
				{ code: "FORBIDDEN", status: 403 },
				{ code: "NOT_FOUND", status: 404 },
				{ code: "HIGHLIGHT_REMOVED", status: 409 },
				{ code: "HIGHLIGHT_RUNNING", status: 409 },
				{ code: "PRICE_CHANGED", status: 409 },
			],
			response: highlightResponseSchema,
			summary: "Pay gems to highlight your own post for a day",
			tags: TAGS,
		}),
		requireUser,
		rateLimit({ key: "social.highlight", max: 10, windowMs: 60_000 }),
		idempotent(),
		validate("param", idParam),
		validate("json", highlightBodySchema),
		async (c) =>
			c.json(
				await highlightPost(
					actorOf(c),
					c.req.valid("param").id,
					c.req.valid("json").gems
				)
			)
	);

// Awards on activity posts (#172). Mounted at /api/social by ../social.ts;
// those of forum threads are in ../forum/awards.
//
// GET   /posts/:id/awards                  who gave them, newest first
// POST  /posts/:id/awards { award, gems }  pay gems to give one
import { AWARD_GIVERS_PAGE } from "@hype/contracts/awards";
import {
	awardBodySchema,
	awardGiversPageSchema,
	awardsResponseSchema,
} from "@hype/contracts/post-extras";
import { cursorQuerySchema, MAX_LIMIT } from "@hype/db/lib/pagination";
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
import { awardPost, listPostAwards } from "../../services/social/awards";
import { actorOf, viewerOf } from "./context";

const TAGS = ["social"];

const idParam = z.object({ id: objectId });

/** A page of who gave awards; the forum reads the same. */
export const awardGiversQuery = cursorQuerySchema.extend({
	limit: z.coerce
		.number()
		.int()
		.min(1)
		.max(MAX_LIMIT)
		.default(AWARD_GIVERS_PAGE),
});

/** One limit for both kinds of awards: they spend the same gems. */
export const AWARD_RATE = { key: "social.award", max: 10, windowMs: 60_000 };

export const postAwardRoutes = new Hono<AppEnv>()
	.get(
		"/posts/:id/awards",
		describe({
			errors: [{ code: "NOT_FOUND", status: 404 }],
			response: awardGiversPageSchema,
			summary: "Who gave awards to a post, newest first",
			tags: TAGS,
		}),
		validate("param", idParam),
		validate("query", awardGiversQuery),
		async (c) =>
			c.json(
				await listPostAwards(
					c.req.valid("param").id,
					c.req.valid("query"),
					viewerOf(c)
				)
			)
	)
	.post(
		"/posts/:id/awards",
		describe({
			errors: [
				{ code: "INSUFFICIENT_FUNDS", status: 400 },
				{ code: "BLOCKED", status: 403 },
				{ code: "FORBIDDEN", status: 403 },
				{ code: "NOT_FOUND", status: 404 },
				{ code: "PRICE_CHANGED", status: 409 },
			],
			response: awardsResponseSchema,
			summary: "Pay gems to give another player's post an award",
			tags: TAGS,
		}),
		requireUser,
		rateLimit(AWARD_RATE),
		idempotent(),
		validate("param", idParam),
		validate("json", awardBodySchema),
		async (c) =>
			c.json(
				await awardPost(
					actorOf(c),
					c.req.valid("param").id,
					c.req.valid("json")
				)
			)
	);

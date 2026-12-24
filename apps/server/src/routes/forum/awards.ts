// Awards on forum threads (#172), as on activity posts (../social/post-awards).
// Mounted on /api/forum next to ../forum.ts.
import {
	awardBodySchema,
	awardGiversPageSchema,
	awardsResponseSchema,
} from "@hype/contracts/post-extras";
import { Hono } from "hono";

import { type AppEnv, rateLimit, requireUser, validate } from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { awardThread, listThreadAwards } from "../../services/forum/awards";
import { actorOf, viewerOf } from "../social/context";
import { AWARD_RATE, awardGiversQuery } from "../social/post-awards";
import { idParam } from "./shared";

const TAGS = ["forum"];

export const forumAwardRoutes = new Hono<AppEnv>()
	.get(
		"/threads/:id/awards",
		describe({
			errors: [{ code: "THREAD_NOT_FOUND", status: 404 }],
			response: awardGiversPageSchema,
			summary: "Who gave awards to a thread, newest first",
			tags: TAGS,
		}),
		validate("param", idParam),
		validate("query", awardGiversQuery),
		async (c) =>
			c.json(
				await listThreadAwards(
					c.req.valid("param").id,
					c.req.valid("query"),
					viewerOf(c)?.id
				)
			)
	)
	.post(
		"/threads/:id/awards",
		describe({
			errors: [
				{ code: "INSUFFICIENT_FUNDS", status: 400 },
				{ code: "BLOCKED", status: 403 },
				{ code: "FORBIDDEN", status: 403 },
				{ code: "THREAD_ARCHIVED", status: 403 },
				{ code: "THREAD_LOCKED", status: 403 },
				{ code: "THREAD_NOT_FOUND", status: 404 },
				{ code: "PRICE_CHANGED", status: 409 },
			],
			response: awardsResponseSchema,
			summary: "Pay gems to give another player's thread an award",
			tags: TAGS,
		}),
		requireUser,
		rateLimit(AWARD_RATE),
		idempotent(),
		validate("param", idParam),
		validate("json", awardBodySchema),
		async (c) =>
			c.json(
				await awardThread(
					actorOf(c),
					c.req.valid("param").id,
					c.req.valid("json")
				)
			)
	);

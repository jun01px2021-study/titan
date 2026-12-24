// Reposting a post and undoing it (#789). A quote is written like any other
// post: POST /posts in ./feed, with a `quotedPostId`.
import { repostBodySchema, repostResultSchema } from "@hype/contracts/social";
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
import { setRepost } from "../../services/social/reposts";
import { actorOf } from "./context";

export const repostRoutes = new Hono<AppEnv>()
	/** PUT /posts/:id/repost { reposted }: the state wanted, so twice is once. */
	.put(
		"/posts/:id/repost",
		describe({
			errors: [
				{ code: "NOT_FOUND", status: 404 },
				{ code: "NOT_SHAREABLE", status: 400 },
				{ code: "BLOCKED", status: 403 },
				{ code: "SHARE_LIMITED", status: 403 },
			],
			response: repostResultSchema,
			summary: "Repost a post to your followers, or undo it",
			tags: ["social"],
		}),
		requireUser,
		rateLimit({ key: "social.repost", max: 60, windowMs: 60_000 }),
		idempotent({ required: false }),
		validate("param", z.object({ id: objectId })),
		validate("json", repostBodySchema),
		async (c) =>
			c.json(
				await setRepost(
					actorOf(c),
					c.req.valid("param").id,
					c.req.valid("json").reposted
				)
			)
	);

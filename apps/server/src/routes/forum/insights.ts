// Forum thread insights (#1213): counting reads of a thread (signed in or
// out, once a reader a day) and the Insights card its author and staff see.
// Mounted on /api/forum next to ../forum.ts.
import {
	threadInsightsQuerySchema,
	threadInsightsSchema,
	threadViewResponseSchema,
} from "@hype/contracts/forum-insights";
import { Hono } from "hono";
import {
	type AppContext,
	type AppEnv,
	rateLimit,
	requireUser,
	validate,
} from "../../lib/http";
import { getClientIp } from "../../lib/rate-limit";
import { describe } from "../../lib/route-meta";
import type { Viewer } from "../../services/forum/shared";
import { threadInsights } from "../../services/forum/thread-insights";
import {
	type Reader,
	recordThreadView,
} from "../../services/forum/thread-views";
import { idParam } from "./shared";

const TAGS = ["forum"];

const viewerOf = (c: AppContext): (Viewer & { role: string }) | null => {
	const user = c.get("user");
	return user ? { id: user.id, role: user.role ?? "user" } : null;
};

const readerOf = (c: AppContext): Reader => ({
	agent: c.req.header("user-agent") ?? null,
	ip: getClientIp(c),
	viewer: viewerOf(c),
});

export const forumInsightRoutes = new Hono<AppEnv>()
	/** POST /threads/:id/view — the thread page loaded (any reader). */
	.post(
		"/threads/:id/view",
		describe({
			response: threadViewResponseSchema,
			summary: "Count a read of a thread (once a reader a day)",
			tags: TAGS,
		}),
		rateLimit({ key: "forum.thread.view", max: 120, windowMs: 60_000 }),
		validate("param", idParam),
		async (c) =>
			c.json(await recordThreadView(c.req.valid("param").id, readerOf(c)))
	)
	/** GET /threads/:id/insights?audience&range — the author's and staff's card. */
	.get(
		"/threads/:id/insights",
		describe({
			errors: [{ code: "FORBIDDEN", status: 403 }],
			response: threadInsightsSchema,
			summary: "Insights of a forum thread (its author and staff)",
			tags: TAGS,
		}),
		requireUser,
		validate("param", idParam),
		validate("query", threadInsightsQuerySchema),
		async (c) =>
			c.json(
				await threadInsights(
					c.req.valid("param").id,
					viewerOf(c),
					c.req.valid("query")
				)
			)
	);

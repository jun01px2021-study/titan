// What a thread tells the signed-in player (#1232). Mounted on /api/forum next
// to ../forum.ts.
//
//   PUT  /threads/:id/notify-level { level }        watching, normal or muted
//   POST /threads/:id/subscription                  toggle (legacy subscribe_thread.php)
//   PUT  /threads/:id/subscription { subscribed }   the on/off older clients know
import { FORUM_NOTIFY_LEVELS } from "@hype/contracts/forum";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppContext,
	type AppEnv,
	currentUser,
	rateLimit,
	requireUser,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import {
	setNotifyLevel,
	toggleSubscription,
} from "../../services/forum/notify-level";
import { idParam } from "./shared";

const MINUTE = 60_000;

const viewerOf = (c: AppContext) => {
	const { id, role } = currentUser(c);
	return { id, role: role ?? "user" };
};

const levelSchema = z.object({
	level: z.enum(FORUM_NOTIFY_LEVELS),
	subscribed: z.boolean(),
});

export const forumNotifyLevelRoutes = new Hono<AppEnv>()
	.put(
		"/threads/:id/notify-level",
		describe({
			errors: [{ code: "THREAD_NOT_FOUND", status: 404 }],
			response: levelSchema,
			summary:
				"Set what a thread notifies the viewer about: watching, normal or muted",
			tags: ["forum"],
		}),
		requireUser,
		rateLimit({ key: "forum.subscribe", max: 30, windowMs: MINUTE }),
		idempotent({ required: false }),
		validate("param", idParam),
		validate("json", z.object({ level: z.enum(FORUM_NOTIFY_LEVELS) })),
		async (c) =>
			c.json(
				await setNotifyLevel(
					viewerOf(c),
					c.req.valid("param").id,
					c.req.valid("json").level
				)
			)
	)
	.post(
		"/threads/:id/subscription",
		requireUser,
		rateLimit({ key: "forum.subscribe", max: 30, windowMs: MINUTE }),
		idempotent({ required: false }),
		validate("param", idParam),
		async (c) =>
			c.json(await toggleSubscription(viewerOf(c), c.req.valid("param").id))
	)
	/** PUT /threads/:id/subscription { subscribed }: explicit state, retry-safe. */
	.put(
		"/threads/:id/subscription",
		requireUser,
		rateLimit({ key: "forum.subscribe", max: 30, windowMs: MINUTE }),
		idempotent({ required: false }),
		validate("param", idParam),
		validate("json", z.object({ subscribed: z.boolean() })),
		async (c) =>
			c.json(
				await toggleSubscription(
					viewerOf(c),
					c.req.valid("param").id,
					c.req.valid("json").subscribed
				)
			)
	);

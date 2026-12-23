// The publishing of an accepted Workshop item, for moderators (#679).
//
//   GET   /api/workshop/submissions/:id/publish        each step and its state
//   POST  /api/workshop/submissions/:id/publish/retry  run what failed again
//
// The steps themselves are the `workshop-publish` job
// (services/workshop/publish).
import {
	WORKSHOP_PUBLISH_STATES,
	WORKSHOP_PUBLISH_STEPS,
} from "@hype/contracts/workshop-publish";
import { Hono } from "hono";
import { z } from "zod";

import { type AppEnv, requireRole, validate } from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { getPublish, retryPublish } from "../../services/workshop/publish/run";
import { idParam } from "./schemas";

/** WorkshopPublishView */
const publishResponse = z.object({
	canRetry: z.boolean(),
	exists: z.boolean(),
	removing: z.boolean(),
	running: z.boolean(),
	steps: z.array(
		z.object({
			at: z.string().nullable(),
			id: z.enum(WORKSHOP_PUBLISH_STEPS),
			message: z.string(),
			price: z
				.object({
					amount: z.number(),
					currency: z.enum(["credits", "gems"]),
				})
				.nullable(),
			state: z.enum(WORKSHOP_PUBLISH_STATES),
		})
	),
});

export const publishRoutes = new Hono<AppEnv>()
	.get(
		"/:id/publish",
		describe({
			response: publishResponse,
			summary: "Publishing steps of an accepted item (moderators)",
		}),
		requireRole("mod"),
		validate("param", idParam),
		async (c) => c.json(await getPublish(c.req.valid("param").id))
	)
	.post(
		"/:id/publish/retry",
		describe({
			response: publishResponse,
			summary: "Run the failed publishing steps again (moderators)",
		}),
		requireRole("mod"),
		idempotent(),
		validate("param", idParam),
		async (c) => c.json(await retryPublish(c.req.valid("param").id))
	);

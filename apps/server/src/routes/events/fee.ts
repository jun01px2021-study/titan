// The gem fee of a new event (#396, services/events/fee.ts).
//
//   GET /api/events/fee         user    what the viewer pays for a new event
//   GET /api/events/admin/fee   admin   the setting
//   PUT /api/events/admin/fee   admin   change it, with a reason (logged)
import {
	eventFeeInputSchema,
	eventFeeSchema,
	eventFeeSettingsSchema,
} from "@hype/contracts/event-fee";
import { Hono } from "hono";

import {
	type AppEnv,
	rateLimit,
	requireRole,
	requireUser,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import {
	eventFeeFor,
	getEventFeeSettings,
	saveEventFeeSettings,
} from "../../services/events/fee";
import { staffActor } from "../../services/events/moderation";
import { mustActor } from "./shared";

/** Mounted at /api/events/fee. */
export const eventFeeRoutes = new Hono<AppEnv>().get(
	"/",
	describe({
		description:
			"The gems a player pays to create an event. 0 for staff, or when the fee is switched off. Send the same number as `gems` with POST /api/events.",
		response: eventFeeSchema,
		summary: "Price of a new event",
	}),
	requireUser,
	async (c) => c.json({ gems: await eventFeeFor(mustActor(c)) })
);

/** Mounted at /api/events/admin/fee. */
export const eventFeeAdminRoutes = new Hono<AppEnv>()
	.get(
		"/",
		describe({
			response: eventFeeSettingsSchema,
			summary: "The event fee setting",
		}),
		requireRole("admin"),
		async (c) => c.json(await getEventFeeSettings())
	)
	.put(
		"/",
		describe({
			description: "0 switches the fee off. The reason goes in the staff log.",
			response: eventFeeSettingsSchema,
			summary: "Change the event fee",
		}),
		requireRole("admin"),
		rateLimit({
			key: "events.fee",
			max: 30,
			store: "memory",
			windowMs: 60_000,
		}),
		idempotent(),
		validate("json", eventFeeInputSchema),
		async (c) =>
			c.json(
				await saveEventFeeSettings(
					staffActor(mustActor(c)),
					c.req.valid("json")
				)
			)
	);

// Feedback on an event that has ended (#389, services/events/feedback.ts).
// Mounted at /api/events.
//
//   GET  /:id/feedback                      the viewer's rating; the summary for hosts and staff
//   PUT  /:id/feedback                user  rate it, or change the rating
//   POST /:id/feedback/:feedbackId/remove   mod   take a comment off (logged)
import { staffReasonSchema } from "@hype/contracts/admin";
import { eventFeedbackViewSchema } from "@hype/contracts/event-feedback";
import {
	EVENT_FEEDBACK_COMMENT_MAX,
	EVENT_RATING_MAX,
} from "@hype/contracts/event-feedback-limits";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	notFound,
	objectId,
	rateLimit,
	requireRole,
	requireUser,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { optionalText } from "../../lib/text-schemas";
import { canView, loadEvent } from "../../services/events/access";
import {
	eventFeedback,
	rateEvent,
	removeFeedbackComment,
} from "../../services/events/feedback";
import { assertNotBanned } from "../chat/context";
import { actorOf, idParam, mustActor } from "./shared";

const feedbackInput = z.object({
	comment: optionalText(EVENT_FEEDBACK_COMMENT_MAX),
	rating: z.number().int().min(1).max(EVENT_RATING_MAX),
});

const feedbackParam = idParam.extend({ feedbackId: objectId });

export const eventFeedbackRoutes = new Hono<AppEnv>()
	.get(
		"/:id/feedback",
		describe({
			description:
				"The viewer's own rating and whether they can rate the event now. `summary` (average, count, spread, comments) is for the host, the co-hosts and staff, null for everyone else.",
			response: eventFeedbackViewSchema,
			summary: "Feedback on an event",
		}),
		validate("param", idParam),
		async (c) => {
			const actor = actorOf(c);
			const event = await loadEvent(c.req.valid("param").id);
			if (!(event && canView(actor, event))) {
				throw notFound("Event not found");
			}
			return c.json(await eventFeedback(actor, event));
		}
	)
	.put(
		"/:id/feedback",
		describe({
			description:
				"For players who answered Going or Maybe, or finished a contract of the event while it ran. One rating per player and event, open for 14 days after the end; sending it again changes it.",
			errors: [
				{ code: "FORBIDDEN", status: 403 },
				{ code: "INVALID_STATE", status: 409 },
			],
			response: eventFeedbackViewSchema,
			summary: "Rate an event that has ended",
		}),
		requireUser,
		rateLimit({ key: "events.feedback", max: 20, windowMs: 60_000 }),
		idempotent(),
		validate("param", idParam),
		validate("json", feedbackInput),
		async (c) => {
			assertNotBanned(c);
			return c.json(
				await rateEvent(
					mustActor(c),
					c.req.valid("param").id,
					c.req.valid("json")
				)
			);
		}
	)
	.post(
		"/:id/feedback/:feedbackId/remove",
		describe({
			description:
				"The rating stays, the comment is gone for good: a later edit by the player does not bring it back.",
			errors: [
				{ code: "FORBIDDEN", status: 403 },
				{ code: "NOT_FOUND", status: 404 },
			],
			response: z.object({ ok: z.literal(true) }),
			summary: "Remove a comment on an event",
		}),
		requireRole("mod"),
		rateLimit({ key: "events.feedback.remove", max: 30, windowMs: 60_000 }),
		idempotent(),
		validate("param", feedbackParam),
		validate("json", staffReasonSchema),
		async (c) => {
			const { feedbackId, id } = c.req.valid("param");
			await removeFeedbackComment(
				mustActor(c),
				id,
				feedbackId,
				c.req.valid("json").reason
			);
			return c.json({ ok: true as const });
		}
	);

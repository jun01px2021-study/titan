// Titan Plus subscribers for staff (/admin/subscribers). Mounted under
// /api/commerce/admin by ./admin.ts. For admins: the list, giving a player
// Titan+ and ending it. Recording a payment by hand stays root (./admin.ts).
import { staffReasonSchema } from "@hype/contracts/admin";
import { isoDateTimeSchema } from "@hype/contracts/dates";
import {
	PLUS_GIFT_DAYS,
	SUBSCRIBER_SORTS,
	SUBSCRIBER_SOURCES,
	SUBSCRIBER_STATUS_ALL,
	SUBSCRIBER_STATUSES,
} from "@hype/contracts/staff-people";
import { pageQuerySchema, pageResult } from "@hype/db/lib/pagination";
import { Hono } from "hono";
import { z } from "zod";

import { type AppEnv, objectId, requireRole, validate } from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { staffActorOf } from "../../lib/staff-audit";
import { endPlus } from "../../services/commerce/subscriber-end";
import { giftPlus } from "../../services/commerce/subscriber-grant";
import { listSubscribers } from "../../services/commerce/subscribers";

const subscriberQuery = pageQuerySchema.extend({
	limit: z.coerce.number().int().min(1).max(100).default(25),
	/** Name, username, or a SteamID in any format. */
	q: z.string().trim().max(64).optional(),
	/** `1`: only subscriptions that renew; `0`: only those that do not. */
	renews: z.enum(["0", "1"]).optional(),
	/** ending (default), newest, longest, name. */
	sort: z.enum(SUBSCRIBER_SORTS).default("ending"),
	/** How the most recent Titan Plus time was obtained. */
	source: z.enum(SUBSCRIBER_SOURCES).optional(),
	status: z
		.enum([...SUBSCRIBER_STATUSES, SUBSCRIBER_STATUS_ALL])
		.default("active"),
});

const count = z.number().int().min(0);

const subscriberRowSchema = z.object({
	avatar: z.string(),
	daysLeft: z.number().int().nullable(),
	id: z.string(),
	lifetime: z.boolean(),
	months: z.number(),
	name: z.string(),
	plusUntil: z.string().nullable(),
	renews: z.boolean(),
	since: z.string().nullable(),
	source: z.enum(SUBSCRIBER_SOURCES),
	staffPerk: z.boolean(),
	steamId: z.string(),
});

const subscriberPageSchema = z.object({
	counts: z.object({
		active: count,
		ended: count,
		ending: count,
		lifetime: count,
	}),
	items: z.array(subscriberRowSchema),
	limit: z.number().int(),
	page: z.number().int(),
	pages: z.number().int(),
	total: count,
});

const endSchema = staffReasonSchema.extend({
	/** Required (true) to end a lifetime Titan Plus. */
	lifetime: z.boolean().optional(),
});

const grantSchema = staffReasonSchema.extend({
	/** Days, a date, or for life. */
	gift: z.discriminatedUnion("kind", [
		z.object({ days: z.literal([...PLUS_GIFT_DAYS]), kind: z.literal("days") }),
		z.object({ kind: z.literal("lifetime") }),
		z.object({ kind: z.literal("until"), until: isoDateTimeSchema }),
	]),
});

const endResultSchema = z.object({
	ok: z.literal(true),
	plusUntil: z.string(),
	previousPlusUntil: z.string().nullable(),
});

export const subscriberRoutes = new Hono<AppEnv>()
	/**
	 * GET /admin/subscribers?q&status&source&renews&sort&page&limit (admin):
	 * Titan Plus subscribers, ending soonest first by default (`ended`: most
	 * recently ended first). Staff who only have Titan Plus as a staff perk
	 * are left out unless `status=all`.
	 */
	.get(
		"/subscribers",
		describe({
			response: subscriberPageSchema,
			summary: "Titan Plus subscribers (admin)",
			tags: ["commerce"],
		}),
		requireRole("admin"),
		validate("query", subscriberQuery),
		async (c) => {
			const { limit, page, q, renews, sort, source, status } =
				c.req.valid("query");
			const { counts, items, total } = await listSubscribers({
				limit,
				page,
				q: q || undefined,
				renews: renews === undefined ? undefined : renews === "1",
				sort,
				source,
				status,
			});
			return c.json({ ...pageResult(items, total, { limit, page }), counts });
		}
	)
	/**
	 * POST /admin/subscribers/:id/grant { gift, reason } (admin): gives the
	 * player Titan+ for some days on top of what they have, until a date, or
	 * for life. Refused for staff and for a lifetime Titan+ (409, see the
	 * service).
	 */
	.post(
		"/subscribers/:id/grant",
		describe({
			errors: [
				{ code: "PROFILE_NOT_FOUND", status: 404 },
				{ code: "PLUS_ALREADY_LIFETIME", status: 409 },
				{ code: "PLUS_ENDS_LATER", status: 409 },
				{ code: "PLUS_STAFF_PERK", status: 409 },
				{ code: "PLUS_SUBSCRIPTION_RENEWS", status: 409 },
			],
			response: endResultSchema,
			summary: "Give a player Titan Plus (admin)",
			tags: ["commerce"],
		}),
		requireRole("admin"),
		idempotent(),
		validate("param", z.object({ id: objectId })),
		validate("json", grantSchema),
		async (c) => {
			const { gift, reason } = c.req.valid("json");
			const result = await giftPlus({
				actor: staffActorOf(c),
				gift:
					gift.kind === "until"
						? { kind: "until", until: new Date(gift.until) }
						: gift,
				reason,
				userId: c.req.valid("param").id,
			});
			return c.json({
				ok: true as const,
				plusUntil: result.plusUntil,
				previousPlusUntil: result.previousPlusUntil,
			});
		}
	)
	/**
	 * POST /admin/subscribers/:id/end { reason, lifetime? } (admin): ends the
	 * player's Titan Plus now. Lifetime needs `lifetime: true`. Refused for
	 * staff and for a subscription that renews (409, see the service).
	 */
	.post(
		"/subscribers/:id/end",
		describe({
			errors: [
				{ code: "PROFILE_NOT_FOUND", status: 404 },
				{ code: "PLUS_NOT_ACTIVE", status: 409 },
				{ code: "PLUS_STAFF_PERK", status: 409 },
				{ code: "PLUS_SUBSCRIPTION_RENEWS", status: 409 },
				{ code: "PLUS_LIFETIME_CONFIRM", status: 409 },
			],
			response: endResultSchema,
			summary: "End a player's Titan Plus now (admin)",
			tags: ["commerce"],
		}),
		requireRole("admin"),
		idempotent(),
		validate("param", z.object({ id: objectId })),
		validate("json", endSchema),
		async (c) => {
			const { lifetime, reason } = c.req.valid("json");
			const result = await endPlus({
				actor: staffActorOf(c),
				lifetime,
				reason,
				userId: c.req.valid("param").id,
			});
			return c.json({
				ok: true as const,
				plusUntil: result.plusUntil,
				previousPlusUntil: result.previousPlusUntil,
			});
		}
	);

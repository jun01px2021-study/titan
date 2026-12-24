// Creator sponsorships in the staff console (/admin/sponsorships, #1363):
// the YouTube sponsorship requests, out of the Support tickets list. Mounted
// at /api/admin by ../admin.ts. Approving stays POST
// /api/support/admin/tickets/:number/sponsorship/approve (it gives the tag).
//
//   GET    /sponsorships?status&amount&period&server&sponsor&cursor  mod  newest first
//   POST   /sponsorships          mod    add one on a sponsor's behalf (staff log)
//   GET    /sponsorships/:id      mod    one, with its conversation (and the sponsor's servers: root)
//   PATCH  /sponsorships/:id      mod    edit (staff log)
//   DELETE /sponsorships/:id      admin  delete, with a reason (staff log)
import { staffReasonSchema } from "@hype/contracts/admin";
import {
	SPONSORSHIP_AMOUNT_FILTERS,
	SPONSORSHIP_PERIOD_RE,
	SPONSORSHIP_STATUS_FILTERS,
	sponsorshipCreateSchema,
	sponsorshipDetailSchema,
	sponsorshipListResponse,
	sponsorshipUpdateSchema,
} from "@hype/contracts/admin-sponsorships";
import { Hono } from "hono";
import { z } from "zod";

import { type AppEnv, requireRole, validate } from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import {
	createSponsorship,
	deleteSponsorship,
	getSponsorship,
	listSponsorships,
	updateSponsorship,
} from "../../services/support/submissions";
import { actorOf, idParam } from "./shared";

const listQuery = z.object({
	amount: z.enum(SPONSORSHIP_AMOUNT_FILTERS).default("all"),
	cursor: z.string().max(512).optional(),
	limit: z.coerce.number().int().min(1).max(100).default(30),
	/** `YYYY-MM`: requested in that month (UTC). */
	period: z.string().regex(SPONSORSHIP_PERIOD_RE).optional(),
	/** Part of the server name staff wrote. */
	server: z.string().trim().max(80).optional(),
	/** Name or SteamID of the sponsor. */
	sponsor: z.string().trim().max(64).optional(),
	status: z.enum(SPONSORSHIP_STATUS_FILTERS).default("all"),
});

const NOT_FOUND = { code: "NOT_FOUND", status: 404 } as const;

export const sponsorshipAdminRoutes = new Hono<AppEnv>()
	.get(
		"/sponsorships",
		describe({
			errors: [{ code: "INVALID_CURSOR", status: 400 }],
			response: sponsorshipListResponse,
			summary: "Creator sponsorships, newest first, by the list's filters",
		}),
		requireRole("mod"),
		validate("query", listQuery),
		async (c) => c.json(await listSponsorships(c.req.valid("query")))
	)
	.post(
		"/sponsorships",
		describe({
			errors: [
				NOT_FOUND,
				{ code: "INVALID_LINK", status: 400 },
				{ code: "INVALID_CREATOR_HANDLE", status: 400 },
				{ code: "ALREADY_REQUESTED", status: 409 },
			],
			response: sponsorshipDetailSchema,
			status: 201,
			summary:
				"Add a creator sponsorship on a sponsor's behalf; opens their conversation (logged)",
		}),
		requireRole("mod"),
		idempotent(),
		validate("json", sponsorshipCreateSchema),
		async (c) =>
			c.json(await createSponsorship(actorOf(c), c.req.valid("json")), 201)
	)
	.get(
		"/sponsorships/:id",
		describe({
			errors: [NOT_FOUND],
			response: sponsorshipDetailSchema,
			summary: "One creator sponsorship with its conversation",
		}),
		requireRole("mod"),
		validate("param", idParam),
		async (c) =>
			c.json(await getSponsorship(c.req.valid("param").id, actorOf(c).role))
	)
	.patch(
		"/sponsorships/:id",
		describe({
			errors: [
				NOT_FOUND,
				{ code: "INVALID_LINK", status: 400 },
				{ code: "INVALID_CREATOR_HANDLE", status: 400 },
				{ code: "ALREADY_REQUESTED", status: 409 },
				{ code: "SPONSORSHIP_APPROVED", status: 409 },
			],
			response: sponsorshipDetailSchema,
			summary: "Edit a creator sponsorship (logged)",
		}),
		requireRole("mod"),
		idempotent(),
		validate("param", idParam),
		validate("json", sponsorshipUpdateSchema),
		async (c) =>
			c.json(
				await updateSponsorship(
					c.req.valid("param").id,
					actorOf(c),
					c.req.valid("json")
				)
			)
	)
	.delete(
		"/sponsorships/:id",
		describe({
			errors: [NOT_FOUND],
			response: z.object({ ok: z.literal(true) }),
			summary:
				"Delete a creator sponsorship; its conversation stays, closed (logged)",
		}),
		requireRole("admin"),
		idempotent(),
		validate("param", idParam),
		validate("json", staffReasonSchema),
		async (c) =>
			c.json(
				await deleteSponsorship(
					c.req.valid("param").id,
					actorOf(c),
					c.req.valid("json").reason
				)
			)
	);

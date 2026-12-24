// Staff votes on what the Workshop puts live (#1824,
// services/workshop-reviews/vote.ts). Mounted at /api/admin by ../admin.ts.
//
//   GET  /workshop-reviews?status=open|closed&kind&q&subject&sort=oldest|newest
//                                          mod   votes (open: oldest first, decided: newest first)
//   GET  /workshop-reviews/settings        mod   share and fewest votes
//   PUT  /workshop-reviews/settings        root  change them (with a reason)
//   GET  /workshop-reviews/:id             mod   one vote: what goes live, every vote and reason
//   POST /workshop-reviews/:id/vote        mod   accept or decline, with a reason (returns the vote)
//   POST /workshop-reviews/:id/decide      root  decide an overdue one (returns the vote)
//
// What goes live is set where the thing itself is: PUT
// /api/inventory/admin/items/from-submission/:id, PUT
// /api/servers/admin/mission-submissions/:id/proposal and PUT
// /api/servers/admin/balance/suggestions/:id/proposal.
import {
	STAFF_VOTE_SORTS,
	STAFF_VOTE_STATUSES,
} from "@hype/contracts/staff-votes";
import {
	WORKSHOP_REVIEW_KINDS,
	workshopReviewDecideInputSchema,
	workshopReviewDetailSchema,
	workshopReviewListResponse,
	workshopReviewSettingsInputSchema,
	workshopReviewSettingsResponse,
	workshopReviewVoteInputSchema,
} from "@hype/contracts/workshop-reviews";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppContext,
	type AppEnv,
	currentUser,
	objectId,
	rateLimit,
	requireRole,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import {
	getWorkshopReviewSettingsView,
	saveWorkshopReviewSettings,
} from "../../services/workshop-reviews/settings";
import {
	getWorkshopReview,
	listWorkshopReviews,
} from "../../services/workshop-reviews/views";
import {
	castWorkshopReviewVote,
	decideWorkshopReview,
} from "../../services/workshop-reviews/vote";
import { actorOf, idParam, isRoot } from "./shared";

const listQuery = z.object({
	kind: z.enum(WORKSHOP_REVIEW_KINDS).optional(),
	q: z.string().trim().max(100).optional(),
	sort: z.enum(STAFF_VOTE_SORTS).optional(),
	/** Open ones when left out; both when `subject` is set. */
	status: z.enum(STAFF_VOTE_STATUSES).optional(),
	/** The submission or balance suggestion voted on. */
	subject: objectId.optional(),
});

const voteLimit = rateLimit({
	key: "admin.workshop-review.vote",
	max: 30,
	windowMs: 60_000,
});

const MISSING = { code: "REVIEW_NOT_FOUND", status: 404 } as const;
const VOTE_ERRORS = [
	MISSING,
	{ code: "REVIEW_CLOSED", status: 409 },
	{ code: "REVIEW_CHANGED", status: 409 },
	{ code: "REVIEW_BLOCKED", status: 409 },
	{ code: "OWN_SUBMISSION", status: 403 },
] as const;

const voter = (c: AppContext) => {
	const actor = actorOf(c);
	return {
		id: String(actor.id),
		isRoot: isRoot(c),
		name: actor.name,
		role: String(currentUser(c).role ?? ""),
		steamId: actor.steamId,
	};
};

export const workshopReviewRoutes = new Hono<AppEnv>()
	.get(
		"/workshop-reviews",
		describe({
			response: workshopReviewListResponse,
			summary: "Staff votes on the Workshop: open ones or the latest decided",
		}),
		requireRole("mod"),
		validate("query", listQuery),
		async (c) => {
			const { status, ...filters } = c.req.valid("query");
			return c.json(
				await listWorkshopReviews(
					actorOf(c).id,
					status ?? (filters.subject ? undefined : "open"),
					filters
				)
			);
		}
	)
	.get(
		"/workshop-reviews/settings",
		describe({
			response: workshopReviewSettingsResponse,
			summary: "Share of staff and fewest votes a Workshop review needs",
		}),
		requireRole("mod"),
		async (c) => c.json(await getWorkshopReviewSettingsView())
	)
	.put(
		"/workshop-reviews/settings",
		describe({
			response: workshopReviewSettingsResponse,
			summary: "Change the Workshop review settings (root, logged)",
		}),
		requireRole("root"),
		idempotent(),
		validate("json", workshopReviewSettingsInputSchema),
		async (c) =>
			c.json(await saveWorkshopReviewSettings(actorOf(c), c.req.valid("json")))
	)
	.get(
		"/workshop-reviews/:id",
		describe({
			errors: [MISSING],
			response: workshopReviewDetailSchema,
			summary: "One Workshop review: what goes live, every vote and its reason",
		}),
		requireRole("mod"),
		validate("param", idParam),
		async (c) =>
			c.json(await getWorkshopReview(voter(c), c.req.valid("param").id))
	)
	.post(
		"/workshop-reviews/:id/vote",
		describe({
			errors: [
				...VOTE_ERRORS,
				{ code: "ALREADY_VOTED", status: 409 },
				{ code: "NOT_A_VOTER", status: 403 },
			],
			response: workshopReviewDetailSchema,
			summary: "Vote to accept or decline (once, with a reason)",
		}),
		requireRole("mod"),
		voteLimit,
		idempotent(),
		validate("param", idParam),
		validate("json", workshopReviewVoteInputSchema),
		async (c) => {
			const actor = voter(c);
			const { id } = c.req.valid("param");
			await castWorkshopReviewVote(actor, id, c.req.valid("json"));
			return c.json(await getWorkshopReview(actor, id));
		}
	)
	.post(
		"/workshop-reviews/:id/decide",
		describe({
			errors: [...VOTE_ERRORS, { code: "REVIEW_NOT_DUE", status: 409 }],
			response: workshopReviewDetailSchema,
			summary: "Decide an overdue Workshop review (root, all staff are told)",
		}),
		requireRole("root"),
		idempotent(),
		validate("param", idParam),
		validate("json", workshopReviewDecideInputSchema),
		async (c) => {
			const actor = voter(c);
			const { id } = c.req.valid("param");
			await decideWorkshopReview(actor, id, c.req.valid("json"));
			return c.json(await getWorkshopReview(actor, id));
		}
	);

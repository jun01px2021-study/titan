// Moderation activity + follow-ups (legacy admin.php / external/admin/index.php,
// load_activities.php, _list_activity.php, update_followup.php,
// _followup_update.php, submit_followup.php, _followup_submit.php) and the
// full server log browser.
import {
	followupInputSchema,
	reviewInputSchema,
	SERVER_LOG_SORTS,
	SERVER_LOG_STATUS_VALUES,
	staffReasonSchema,
} from "@hype/contracts/admin";
import {
	cursorFilter,
	cursorPage,
	cursorQuerySchema,
} from "@hype/db/lib/pagination";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	currentUser,
	forbidden,
	objectId,
	rateLimit,
	requireRole,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import {
	toLogRowsWithUndo,
	undoStaffAction,
} from "../../services/admin/log-undo";
import {
	listLogHostnames,
	listMyActivity,
	listTeamActivity,
	reviewFollowup,
	searchLogs,
	submitFollowup,
} from "../../services/admin/logs";
import { actorOf, idParam, isRoot } from "./shared";

export const activityRoutes = new Hono<AppEnv>()
	/** GET /api/admin/activity?view=team|mine — root defaults to team, staff to mine. */
	.get(
		"/activity",
		requireRole("mod"),
		validate("query", z.object({ view: z.enum(["team", "mine"]).optional() })),
		async (c) => {
			const root = isRoot(c);
			const view = c.req.valid("query").view ?? (root ? "team" : "mine");
			if (view === "team") {
				if (!root) {
					throw forbidden("Root only");
				}
				return c.json({ view, ...(await listTeamActivity()) });
			}
			return c.json({ view, ...(await listMyActivity(currentUser(c).id)) });
		}
	)
	/** POST /api/admin/activity/:id/review { action: "request" | "accept" | "reject" } — root. */
	.post(
		"/activity/:id/review",
		requireRole("root"),
		idempotent(),
		validate("param", z.object({ id: objectId })),
		validate("json", reviewInputSchema),
		async (c) => {
			const { id } = c.req.valid("param");
			const { action } = c.req.valid("json");
			const log = await reviewFollowup(id, action, currentUser(c).id);
			return c.json({ log });
		}
	)
	/** POST /api/admin/activity/:id/followup { explanation } — staff, own logs only. */
	.post(
		"/activity/:id/followup",
		requireRole("mod"),
		rateLimit({ key: "admin.followup", max: 20, windowMs: 60_000 }),
		idempotent(),
		validate("param", z.object({ id: objectId })),
		validate("json", followupInputSchema),
		async (c) => {
			const { id } = c.req.valid("param");
			const { explanation } = c.req.valid("json");
			const log = await submitFollowup(id, currentUser(c).id, explanation);
			return c.json({ log });
		}
	)
	/** GET /api/admin/logs?cursor&limit&q&hostname&status&actor&sort — admin+. */
	.get(
		"/logs",
		requireRole("admin"),
		validate(
			"query",
			cursorQuerySchema.extend({
				actor: objectId.optional(),
				hostname: z.string().max(128).optional(),
				q: z.string().trim().max(100).optional(),
				sort: z.enum(SERVER_LOG_SORTS).optional(),
				status: z.enum(SERVER_LOG_STATUS_VALUES).optional(),
			})
		),
		async (c) => {
			const { cursor, limit, actor, hostname, q, sort, status } =
				c.req.valid("query");
			const oldestFirst = sort === "oldest";
			const docs = await searchLogs(
				{
					actorId: actor,
					hostname,
					limit,
					oldestFirst,
					q: q || undefined,
					status,
				},
				cursorFilter(cursor, "_id", oldestFirst ? 1 : -1)
			);
			const page = cursorPage(docs, limit, (d) => ({
				id: d._id,
				v: String(d._id),
			}));
			return c.json({
				...page,
				items: await toLogRowsWithUndo(page.items, actorOf(c)),
			});
		}
	)
	/** POST /api/admin/logs/:id/undo { reason }: once per entry, admin+. */
	.post(
		"/logs/:id/undo",
		describe({
			errors: [
				{ code: "FORBIDDEN", status: 403 },
				{ code: "NOT_FOUND", status: 404 },
				{ code: "NOT_UNDOABLE", status: 409 },
				{ code: "ALREADY_UNDONE", status: 409 },
				{ code: "CHANGED_SINCE", status: 409 },
			],
			response: z.object({ ok: z.literal(true) }),
			summary: "Undo a staff action from the staff log, once (logged)",
		}),
		requireRole("admin"),
		rateLimit({ key: "admin.log-undo", max: 30, windowMs: 60_000 }),
		idempotent(),
		validate("param", idParam),
		validate("json", staffReasonSchema),
		async (c) => {
			await undoStaffAction(
				actorOf(c),
				c.req.valid("param").id,
				c.req.valid("json").reason
			);
			return c.json({ ok: true as const });
		}
	)
	/** GET /api/admin/logs/hostnames — filter options. */
	.get("/logs/hostnames", requireRole("admin"), async (c) =>
		c.json({ hostnames: await listLogHostnames() })
	);

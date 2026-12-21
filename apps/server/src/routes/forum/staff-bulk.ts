// POST /api/forum/staff/bulk (#1214): one staff action on many threads or
// replies, mounted into ./staff.ts (mod or higher). Each row is checked and
// logged by the service; the answer lists what changed and what was skipped.
import {
	FORUM_BULK_MAX,
	FORUM_BULK_REASON_ACTIONS,
	FORUM_REPLY_BULK_ACTIONS,
	FORUM_THREAD_BULK_ACTIONS,
	type ForumBulkInput,
} from "@hype/contracts/forum-bulk";
import {
	STAFF_CONTENT_STATES,
	STAFF_THREAD_STATES,
} from "@hype/contracts/staff-content";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	objectId,
	rateLimit,
	requireRole,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { bulkForum } from "../../services/forum/staff-bulk";
import { actorOf } from "../admin/shared";

const author = z.string().trim().max(64).optional();
const q = z.string().trim().max(100).optional();
const ids = z
	.array(objectId)
	.min(1)
	.max(FORUM_BULK_MAX)
	.optional()
	.describe("Picked ids");
const reason = z
	.string()
	.trim()
	.min(3)
	.max(500)
	.optional()
	.describe("remove and restore: saved in the staff log");

const needsReason = (action: string) =>
	(FORUM_BULK_REASON_ACTIONS as readonly string[]).includes(action);

export const forumBulkBody = z
	.discriminatedUnion("kind", [
		z.object({
			action: z.enum(FORUM_THREAD_BULK_ACTIONS),
			categoryId: objectId
				.optional()
				.describe("move: the one category the threads end up in"),
			filter: z
				.object({
					author,
					category: objectId.optional(),
					q,
					state: z.enum(STAFF_THREAD_STATES),
				})
				.optional()
				.describe("Every thread the staff list filter matches"),
			ids,
			kind: z.literal("threads"),
			reason,
		}),
		z.object({
			action: z.enum(FORUM_REPLY_BULK_ACTIONS),
			filter: z
				.object({
					author,
					q,
					state: z.enum(STAFF_CONTENT_STATES),
					thread: objectId.optional(),
				})
				.optional()
				.describe("Every reply the staff list filter matches"),
			ids,
			kind: z.literal("replies"),
			reason,
		}),
	])
	.refine((b) => (b.ids === undefined) !== (b.filter === undefined), {
		message: "Send either ids or filter.",
	})
	.refine((b) => !needsReason(b.action) || Boolean(b.reason), {
		message: "Give a reason for the staff log.",
		path: ["reason"],
	})
	.refine(
		(b) => b.kind !== "threads" || b.action !== "move" || Boolean(b.categoryId),
		{ message: "Pick the category to move to.", path: ["categoryId"] }
	);

const bulkResultSchema = z.object({
	changed: z.array(z.string()),
	skipped: z.array(z.object({ id: z.string(), why: z.string() })),
});

export const forumStaffBulkRoutes = new Hono<AppEnv>().post(
	"/bulk",
	describe({
		errors: [
			{ code: "BULK_SIZE", status: 400 },
			{ code: "INVALID_TAG", status: 400 },
		],
		response: bulkResultSchema,
		summary:
			"One staff action on many threads or replies (each checked and logged) (mod)",
		tags: ["forum"],
	}),
	requireRole("mod"),
	rateLimit({ key: "forum.staff.bulk", max: 20, windowMs: 60_000 }),
	idempotent(),
	validate("json", forumBulkBody),
	async (c) =>
		c.json(await bulkForum(actorOf(c), c.req.valid("json") as ForumBulkInput))
);

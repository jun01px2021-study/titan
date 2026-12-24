// Staff console: community writers and the blog posts they send in (#232).
// Mounted at /api/social/staff. Mods read; publishing, turning down and
// changing who is a writer need admin, like every other change to the blog
// (./blog.ts, ./staff-news.ts).
//
//   GET    /blog-drafts?status&cursor   mod    waiting (oldest first) or decided
//   GET    /blog-drafts/:id             mod    a waiting post, with its text
//   POST   /blog-drafts/:id/publish     admin  { submittedAt } → on the blog
//   POST   /blog-drafts/:id/reject      admin  { reason, submittedAt }
//   GET    /blog-writers                mod    everyone with the writer role
//   PUT    /blog-writers/:userId        admin  give a player the role
//   DELETE /blog-writers/:userId        admin  take it away
import {
	BLOG_DRAFT_STAFF_STATUSES,
	BLOG_DRAFT_ERROR_CODES as CODES,
} from "@hype/contracts/blog-drafts";
import {
	blogDraftPublishBodySchema,
	blogDraftPublishedSchema,
	blogDraftRejectBodySchema,
	blogDraftRejectedSchema,
	blogWriterListSchema,
	blogWriterResultSchema,
	staffBlogDraftPageSchema,
	staffBlogDraftSchema,
} from "@hype/contracts/blog-drafts-schemas";
import { cursorQuerySchema } from "@hype/db/lib/pagination";
import { Hono } from "hono";
import { z } from "zod";

import { type AppEnv, objectId, requireRole, validate } from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { staffActorOf } from "../../lib/staff-audit";
import {
	getWaitingDraft,
	listSentDrafts,
	publishDraft,
	rejectDraft,
} from "../../services/social/blog-drafts-review";
import {
	addBlogWriter,
	listBlogWriters,
	removeBlogWriter,
} from "../../services/social/blog-writers";

const tags = ["social"];
const idParam = z.object({ id: objectId });
const userParam = z.object({ userId: objectId });

const listQuery = cursorQuerySchema.extend({
	status: z.enum(BLOG_DRAFT_STAFF_STATUSES).default("review"),
});

const NOT_FOUND = { code: "NOT_FOUND", status: 404 } as const;
const NOT_WAITING = { code: CODES.notWaiting, status: 409 } as const;

export const staffWriterRoutes = new Hono<AppEnv>()
	.get(
		"/blog-drafts",
		describe({
			errors: [{ code: "INVALID_CURSOR", status: 400 }],
			response: staffBlogDraftPageSchema,
			summary: "Blog posts writers sent in: waiting, published or turned down",
			tags,
		}),
		requireRole("mod"),
		validate("query", listQuery),
		async (c) => c.json(await listSentDrafts(c.req.valid("query")))
	)
	.get(
		"/blog-drafts/:id",
		describe({
			errors: [NOT_FOUND],
			response: staffBlogDraftSchema,
			summary: "A writer's post waiting for a decision, with its text",
			tags,
		}),
		requireRole("mod"),
		validate("param", idParam),
		async (c) => c.json(await getWaitingDraft(c.req.valid("param").id))
	)
	.post(
		"/blog-drafts/:id/publish",
		describe({
			description:
				"Puts the post on the blog under the writer's name, tells the writer and closes the draft. `submittedAt` is that of the version you read: a post sent again since is a 409.",
			errors: [
				{ code: "PATCH_NOT_FOUND", status: 400 },
				NOT_FOUND,
				NOT_WAITING,
			],
			response: blogDraftPublishedSchema,
			summary: "Publish a writer's post",
			tags,
		}),
		requireRole("admin"),
		idempotent(),
		validate("param", idParam),
		validate("json", blogDraftPublishBodySchema),
		async (c) =>
			c.json({
				blogPostId: await publishDraft(
					staffActorOf(c),
					c.req.valid("param").id,
					c.req.valid("json").submittedAt
				),
			})
	)
	.post(
		"/blog-drafts/:id/reject",
		describe({
			description:
				"The writer reads the reason and can change the post and send it again.",
			errors: [NOT_FOUND, NOT_WAITING],
			response: blogDraftRejectedSchema,
			summary: "Turn down a writer's post with a reason",
			tags,
		}),
		requireRole("admin"),
		idempotent(),
		validate("param", idParam),
		validate("json", blogDraftRejectBodySchema),
		async (c) => {
			await rejectDraft(
				staffActorOf(c),
				c.req.valid("param").id,
				c.req.valid("json")
			);
			return c.json({ rejected: true as const });
		}
	)
	.get(
		"/blog-writers",
		describe({
			response: blogWriterListSchema,
			summary: "Everyone with the writer role",
			tags,
		}),
		requireRole("mod"),
		async (c) => c.json(await listBlogWriters())
	)
	.put(
		"/blog-writers/:userId",
		describe({
			errors: [{ code: CODES.playerNotFound, status: 404 }],
			response: blogWriterResultSchema,
			summary: "Give a player the writer role",
			tags,
		}),
		requireRole("admin"),
		idempotent(),
		validate("param", userParam),
		async (c) => {
			await addBlogWriter(staffActorOf(c), c.req.valid("param").userId);
			return c.json({ writer: true });
		}
	)
	.delete(
		"/blog-writers/:userId",
		describe({
			errors: [NOT_FOUND],
			response: blogWriterResultSchema,
			summary: "Take the writer role from a player",
			tags,
		}),
		requireRole("admin"),
		idempotent(),
		validate("param", userParam),
		async (c) => {
			await removeBlogWriter(staffActorOf(c), c.req.valid("param").userId);
			return c.json({ writer: false });
		}
	);

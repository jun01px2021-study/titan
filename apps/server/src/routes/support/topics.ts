// Public support topics (#166; services/support/topics.ts and topic-list.ts).
// Mounted at /api/support/topics and /api/support/admin by ../support.ts; the
// owner's side is with their ticket (./tickets.ts, /tickets/:number/topic).
//
//   GET    /topics?q&category&page&limit    anyone  public topics, newest first
//   GET    /topics/:number                  anyone  one topic; one that is not
//                                                   public: its owner and staff
//   PATCH  /admin/topics/:number            mod     make private, allow again,
//                                                   lock, unlock (staff log)
import {
	PUBLIC_TOPIC_CATEGORIES,
	TOPIC_REPLIES_MAX,
	TOPIC_STAFF_ACTIONS,
	TOPIC_VISIBILITIES,
} from "@hype/contracts/support-topics";
import { pageQuerySchema } from "@hype/db/lib/pagination";
import { Hono } from "hono";
import { z } from "zod";

import { type AppEnv, objectId, requireRole, validate } from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { listSearchQ } from "../../lib/list-search-query";
import { describe } from "../../lib/route-meta";
import { getTopic, listTopics } from "../../services/support/topic-list";
import { moderateTopic } from "../../services/support/topics";
import { actorOf, maybeActor, numberParam } from "./shared";

export const topicStateSchema = z.object({
	locked: z.boolean(),
	number: z.number().int(),
	shared: z.boolean(),
	visibility: z.enum(TOPIC_VISIBILITIES),
});

/** PUT /tickets/:number/topic: the replies to show with the ticket's own text. */
export const topicPublishBody = z.object({
	replyIds: z.array(objectId).max(TOPIC_REPLIES_MAX),
});

const topicSchema = z.object({
	answered: z.boolean(),
	author: z.object({
		avatar: z.string(),
		id: z.string(),
		level: z.number(),
		name: z.string(),
		nameColor: z.string(),
		rebirths: z.number().optional(),
		role: z.string(),
		steamId: z.string().nullable(),
	}),
	category: z.string(),
	createdAt: z.string(),
	locked: z.boolean(),
	number: z.number().int(),
	title: z.string(),
});

const topicListSchema = z.object({
	items: z.array(topicSchema.extend({ commentCount: z.number().int() })),
	limit: z.number().int(),
	page: z.number().int(),
	pages: z.number().int(),
	total: z.number().int(),
});

const topicDetailSchema = topicSchema.extend({
	excerpt: z.string(),
	posts: z.array(
		z.object({
			createdAt: z.string(),
			html: z.string(),
			staff: z.boolean(),
		})
	),
	shared: z.boolean(),
	visibility: z.enum(TOPIC_VISIBILITIES),
});

const topicListQuery = pageQuerySchema.extend({
	category: z.enum(PUBLIC_TOPIC_CATEGORIES).optional(),
	q: listSearchQ,
});

const notFound = { code: "NOT_FOUND", status: 404 };

export const topicRoutes = new Hono<AppEnv>()
	.get(
		"/",
		describe({
			response: topicListSchema,
			summary:
				"Public support topics, newest first; `q` searches title, category, number and public messages",
		}),
		validate("query", topicListQuery),
		async (c) => c.json(await listTopics(c.req.valid("query")))
	)
	.get(
		"/:number",
		describe({
			errors: [notFound],
			response: topicDetailSchema,
			summary:
				"One support topic; one that is not public only for its owner and staff",
		}),
		validate("param", numberParam),
		async (c) =>
			c.json(await getTopic(c.req.valid("param").number, maybeActor(c)))
	);

export const topicAdminRoutes = new Hono<AppEnv>().patch(
	"/topics/:number",
	describe({
		errors: [notFound],
		response: topicStateSchema,
		summary:
			"Make a public support topic private, allow it again, lock or unlock it (staff log)",
	}),
	requireRole("mod"),
	idempotent(),
	validate("param", numberParam),
	validate("json", z.object({ action: z.enum(TOPIC_STAFF_ACTIONS) })),
	async (c) =>
		c.json(
			await moderateTopic(
				c.req.valid("param").number,
				actorOf(c),
				c.req.valid("json").action
			)
		)
);

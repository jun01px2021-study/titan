// Drafts of posts, forum threads and comments (#240): saved to the account
// while the player writes, so closing the window or the tab loses nothing.
// Only the writer reaches them.
//
//   GET    /drafts               user    my posts, last saved first
//   GET    /drafts?kind=thread   user    my forum threads
//   GET    /drafts/boxes         user    what is in the boxes of the site
//   PUT    /drafts/:id           user    save a draft (the browser makes the id)
//   DELETE /drafts/:id           user    delete a draft and its unused pictures
//   DELETE /drafts/:id?posted=1  user    it was posted: its pictures stay
import {
	postDraftBodySchema,
	postDraftListSchema,
	postDraftRemovedSchema,
	postDraftSchema,
} from "@hype/contracts/post-drafts";
import { mongoose } from "@hype/db";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	currentUser,
	rateLimit,
	requireUser,
	validate,
} from "../../lib/http";
import { describe } from "../../lib/route-meta";
import {
	deleteDraft,
	listBoxDrafts,
	listDrafts,
	saveDraft,
} from "../../services/social/post-drafts";

const draftParam = z.object({ id: z.uuid() });
const listQuery = z.object({
	kind: z.enum(["post", "thread"]).default("post"),
});
const removeQuery = z.object({ posted: z.enum(["1"]).optional() });

// A box saves every couple of seconds while someone writes.
const saveLimit = rateLimit({
	key: "social.draft.save",
	max: 90,
	windowMs: 60_000,
});
const removeLimit = rateLimit({
	key: "social.draft.remove",
	max: 60,
	windowMs: 60_000,
});

const viewerId = (c: Parameters<typeof currentUser>[0]) =>
	new mongoose.Types.ObjectId(currentUser(c).id);

export const draftRoutes = new Hono<AppEnv>()
	.get(
		"/",
		describe({
			response: postDraftListSchema,
			summary: "Your drafts of posts or forum threads, last saved first",
			tags: ["social"],
		}),
		requireUser,
		validate("query", listQuery),
		async (c) =>
			c.json(await listDrafts(viewerId(c), c.req.valid("query").kind))
	)
	.get(
		"/boxes",
		describe({
			response: postDraftListSchema,
			summary: "What you left in the text boxes of the site",
			tags: ["social"],
		}),
		requireUser,
		async (c) => c.json(await listBoxDrafts(viewerId(c)))
	)
	.put(
		"/:id",
		describe({
			errors: [
				{ code: "NOT_FOUND", status: 404 },
				{ code: "PLAYER_NOT_FOUND", status: 404 },
				{ code: "DRAFT_LIMIT", status: 409 },
			],
			response: postDraftSchema,
			summary: "Save a draft (safe to retry)",
			tags: ["social"],
		}),
		requireUser,
		saveLimit,
		validate("param", draftParam),
		validate("json", postDraftBodySchema),
		async (c) =>
			c.json(
				await saveDraft(
					viewerId(c),
					c.req.valid("param").id,
					c.req.valid("json")
				)
			)
	)
	.delete(
		"/:id",
		describe({
			response: postDraftRemovedSchema,
			summary: "Delete a draft (posted=1 keeps its pictures)",
			tags: ["social"],
		}),
		requireUser,
		removeLimit,
		validate("param", draftParam),
		validate("query", removeQuery),
		async (c) => {
			await deleteDraft(viewerId(c), c.req.valid("param").id, {
				posted: c.req.valid("query").posted === "1",
			});
			return c.json({ removed: true as const });
		}
	);

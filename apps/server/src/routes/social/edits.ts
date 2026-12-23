// Edits after posting (#908): the edit history of posts, comments, forum
// threads and replies, and the author's edit of their own comment. A post's
// edit is in ./feed, a forum reply's in ../forum/comment-edit.
import {
	EDIT_TARGETS,
	editedCommentSchema,
	editHistorySchema,
} from "@hype/contracts/revisions";
import { COMMENT_MAX_LENGTH, contentBodySchema } from "@hype/contracts/social";
import { Hono } from "hono";
import { z } from "zod";
import {
	type AppEnv,
	objectId,
	rateLimit,
	requireUser,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { editComment } from "../../services/social/post-edit";
import { editHistory } from "../../services/social/revisions";
import { actorOf, viewerOf } from "./context";

const historyParam = z.object({ id: objectId, type: z.enum(EDIT_TARGETS) });

export const editRoutes = new Hono<AppEnv>()
	/** GET /history/:type/:id: every version; a deleted item's is for staff. */
	.get(
		"/history/:type/:id",
		describe({
			errors: [{ code: "NOT_FOUND", status: 404 }],
			response: editHistorySchema,
			summary:
				"Edit history of a post, comment, forum thread or reply, oldest first",
			tags: ["social"],
		}),
		validate("param", historyParam),
		async (c) => {
			const { id, type } = c.req.valid("param");
			return c.json(await editHistory(type, id, viewerOf(c)));
		}
	)
	/** PATCH /comments/:id { content }: the author edits their comment. */
	.patch(
		"/comments/:id",
		describe({
			response: editedCommentSchema,
			summary: "Edit your own comment or reply on a post",
			tags: ["social"],
		}),
		requireUser,
		rateLimit({ key: "social.comment.edit", max: 20, windowMs: 60_000 }),
		idempotent({ required: false }),
		validate("param", z.object({ id: objectId })),
		validate("json", contentBodySchema(COMMENT_MAX_LENGTH)),
		async (c) =>
			c.json({
				comment: await editComment(
					actorOf(c),
					c.req.valid("param").id,
					c.req.valid("json").content
				),
			})
	);

// Edit history (#908) of a post, a post comment, a forum thread or a forum
// reply: GET /api/social/history/:type/:id. Also the answers of the routes
// that edit a comment or a forum reply.
import { z } from "zod";

export const EDIT_TARGETS = ["post", "comment", "thread", "reply"] as const;
export type EditTarget = (typeof EDIT_TARGETS)[number];

/** One version of the item, oldest first; the last one is what shows now. */
export const editVersionSchema = z.object({
	/** When this version was written (posted, or the edit that made it). */
	at: z.string(),
	/** This is the version shown now. */
	current: z.boolean(),
	/** Who wrote it: the author, or the moderator who edited it. */
	editor: z
		.object({ avatar: z.string(), id: z.string(), name: z.string() })
		.nullable(),
	/** Text (markdown) of this version. */
	message: z.string(),
	/** A moderator, not the author, made this version. */
	moderator: z.boolean(),
	/** Replaced by a fix within 2 minutes of posting: staff only. */
	quick: z.boolean(),
	/** Forum threads: the title of this version. */
	title: z.string().nullable(),
});
export type EditVersion = z.infer<typeof editVersionSchema>;

export const editHistorySchema = z.object({
	/** The item is deleted: only staff see this history. */
	deleted: z.boolean(),
	versions: z.array(editVersionSchema),
});
export type EditHistory = z.infer<typeof editHistorySchema>;

/** PATCH /api/social/comments/:id and /api/forum/comments/:id. */
export const editedCommentSchema = z.object({
	comment: z.looseObject({
		createdAt: z.string(),
		html: z.string(),
		id: z.string(),
	}),
});

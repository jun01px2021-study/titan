// A profile's Replies tab (#965): GET /api/social/profiles/:steamId/replies.
import { z } from "zod";

/** A feed post or a comment as the feed sends it (every field kept). */
const feedRowSchema = z.looseObject({
	createdAt: z.string(),
	html: z.string(),
	id: z.string(),
	likeCount: z.number().int(),
	liked: z.boolean(),
});

export const profileReplySchema = z.object({
	/** The post replied to, as in the feed (another player's, a news or system post). */
	post: feedRowSchema.extend({ commentCount: z.number().int() }),
	/** The player's reply under it; `fold` when the viewer reported it (#201). */
	reply: feedRowSchema.extend({
		postId: z.string(),
		replyTo: z.string().nullable(),
	}),
});

export const profileRepliesPageSchema = z.object({
	/** Newest first. */
	items: z.array(profileReplySchema),
	nextCursor: z.string().nullable(),
});

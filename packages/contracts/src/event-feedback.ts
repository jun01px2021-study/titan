// Feedback on an event that has ended (#389): one rating per player with an
// optional comment. Only the hosts and staff read the summary.
import { z } from "zod";

import { EVENT_RATING_MAX } from "./event-feedback-limits";

const rating = z.number().int().min(1).max(EVENT_RATING_MAX);

/** What the viewer sent. */
export const eventFeedbackAnswerSchema = z.object({
	comment: z.string(),
	/** Staff removed the comment: it does not come back with an edit. */
	commentRemoved: z.boolean(),
	rating,
});
export type EventFeedbackAnswer = z.infer<typeof eventFeedbackAnswerSchema>;

export const eventFeedbackCommentSchema = z.object({
	author: z.object({ name: z.string(), steamId: z.string() }).nullable(),
	comment: z.string(),
	createdAt: z.string(),
	id: z.string(),
	rating,
});
export type EventFeedbackComment = z.infer<typeof eventFeedbackCommentSchema>;

export const eventFeedbackSummarySchema = z.object({
	average: z.number(),
	/** Staff only: the viewer can remove a comment. */
	canRemove: z.boolean(),
	/** All comments; the list below holds the latest. */
	commentCount: z.number().int(),
	/** The latest comments, newest first. */
	comments: z.array(eventFeedbackCommentSchema),
	count: z.number().int(),
	/** How many players gave each rating, 1 star first. */
	spread: z.array(z.number().int()).length(EVENT_RATING_MAX),
});
export type EventFeedbackSummary = z.infer<typeof eventFeedbackSummarySchema>;

/** GET /api/events/:id/feedback. */
export const eventFeedbackViewSchema = z.object({
	/** The viewer can rate the event, or change their rating, now. */
	canRate: z.boolean(),
	mine: eventFeedbackAnswerSchema.nullable(),
	/** For the hosts and staff, otherwise null. */
	summary: eventFeedbackSummarySchema.nullable(),
	/** Ratings are open until then. Null before the end and once they closed. */
	until: z.string().nullable(),
});
export type EventFeedbackView = z.infer<typeof eventFeedbackViewSchema>;

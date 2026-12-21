/**
 * Forum thread insights (#1213): the post insights card (#790) for a forum
 * thread, seen by its author and by staff. Shared by the server (validation,
 * OpenAPI) and the web client (types).
 */
import { z } from "zod";
import {
	INSIGHT_AUDIENCES,
	INSIGHT_RANGES,
	insightMetricSchema,
	insightSeriesSchema,
	postInsightsQuerySchema,
} from "./social-insights";

/** GET /api/forum/threads/:id/insights?audience&range (same filters as posts). */
export const threadInsightsQuerySchema = postInsightsQuerySchema;
export type ThreadInsightsQuery = z.infer<typeof threadInsightsQuerySchema>;

/** POST /api/forum/threads/:id/view. */
export const threadViewResponseSchema = z.object({
	/** The signed-in reader's first view ever (ForumThread.viewCount, trending). */
	counted: z.boolean(),
	/** The reader's view for today was new (insights). */
	daily: z.boolean(),
});

/** GET /api/forum/threads/:id/insights (the thread's author and staff only). */
export const threadInsightsSchema = z.object({
	audience: z.enum(INSIGHT_AUDIENCES),
	/** Hours per point of `series` and `engagement`. */
	bucketHours: z.number().int(),
	/**
	 * Replies, reactions and subscribes so far at the end of each bucket, this
	 * thread (`post`) and the author's typical thread.
	 */
	engagement: insightSeriesSchema,
	metrics: z.object({
		/** Players subscribed to the thread (the bell), the author left out. */
		follows: insightMetricSchema,
		/** Emote reactions on the thread from other players. */
		reactions: insightMetricSchema,
		/**
		 * Signed-in players who ever opened the thread (the forum's public view
		 * count, back to the old site), the author left out.
		 */
		reach: insightMetricSchema,
		/** Replies and nested replies from other players, deleted ones left out. */
		replies: insightMetricSchema,
		/** Distinct readers (signed in or out) since view counting began. */
		viewers: insightMetricSchema,
		/** Reads, once per reader a day, bots and the author left out. */
		views: insightMetricSchema,
	}),
	postedAt: z.string(),
	range: z.enum(INSIGHT_RANGES),
	/** Views so far at the end of each bucket, this thread (`post`) and the typical one. */
	series: insightSeriesSchema,
	/** How many earlier threads "Your typical thread" is made of (up to 20). */
	typicalOf: z.number().int(),
});
export type ThreadInsights = z.infer<typeof threadInsightsSchema>;

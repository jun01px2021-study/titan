/**
 * What an activity post can carry besides its text: a poll (#354) and a paid
 * highlight (#345). Limits and prices live in ./polls and ./social-limits
 * (zod-free, for client components).
 */
import { z } from "zod";

/** The poll of a post or a forum thread (`PollView` in ./forum). */
export const pollViewSchema = z.object({
	createdAt: z.string(),
	expired: z.boolean(),
	expiresAt: z.string().nullable(),
	id: z.string(),
	length: z.number(),
	myVote: z.string().nullable(),
	options: z.array(
		z.object({ id: z.string(), name: z.string(), votes: z.number() })
	),
	question: z.string(),
	resultsHidden: z.literal(true).optional(),
	totalVotes: z.number(),
});

/** The price the player agreed to; another price is refused. */
export const highlightBodySchema = z.object({
	gems: z.number().int().min(1),
});

export const highlightResponseSchema = z.object({
	highlightedUntil: z.string(),
});
export type HighlightResponse = z.infer<typeof highlightResponseSchema>;

export const highlightRemovedSchema = z.object({
	highlighted: z.literal(false),
});

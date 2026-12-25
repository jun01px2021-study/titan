// The staff queue of community votes nobody has reviewed yet
// (GET /api/admin/community-votes, #393), shown at
// /admin/workshop-reviews/votes. Accepting and closing one use the vote's own
// routes (`POST /api/workshop/votes/:id/accept` and `/close`).
import { z } from "zod";

import { staffVotePerson } from "./staff-votes";

/** One option with its answers so far (`VoteResultRow` in ./workshop). */
const communityVoteResult = z.object({
	count: z.number().int(),
	optionId: z.string(),
	/** Of the answers, voting tickets not counted. */
	percentage: z.number(),
	text: z.string(),
	ticketCount: z.number().int(),
	winner: z.boolean(),
});

export const communityVoteQueueItem = z.object({
	author: staffVotePerson,
	category: z.enum(["bug", "suggestion", "none"]),
	createdAt: z.string(),
	/** The question's text, cleaned for showing; empty when there is none. */
	descriptionHtml: z.string(),
	/** Null: it runs until someone closes it. */
	endsAt: z.string().nullable(),
	/** Its end has passed: nobody can vote any more. */
	expired: z.boolean(),
	id: z.string(),
	options: z.array(z.object({ id: z.string(), text: z.string() })),
	/** Null while players can still bet on the outcome. */
	results: z.array(communityVoteResult).nullable(),
	title: z.string(),
	/** Answers so far, voting tickets not counted. */
	votes: z.number().int(),
});
export type CommunityVoteQueueItem = z.infer<typeof communityVoteQueueItem>;

export const communityVoteQueueResponse = z.object({
	items: z.array(communityVoteQueueItem),
	nextCursor: z.string().nullable(),
});
export type CommunityVoteQueueResponse = z.infer<
	typeof communityVoteQueueResponse
>;

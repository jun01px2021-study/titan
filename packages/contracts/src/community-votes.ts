// The staff queue of community votes nobody has reviewed yet
// (GET /api/admin/community-votes, #393), shown at
// /admin/workshop-reviews/votes. Accepting and closing one use the vote's own
// routes (`POST /api/workshop/votes/:id/accept` and `/close`).
import { z } from "zod";

import { staffVotePerson } from "./staff-votes";

export const communityVoteQueueItem = z.object({
	author: staffVotePerson,
	category: z.enum(["bug", "suggestion", "none"]),
	createdAt: z.string(),
	/** Null: it runs until someone closes it. */
	endsAt: z.string().nullable(),
	/** Its end has passed: nobody can vote any more. */
	expired: z.boolean(),
	id: z.string(),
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

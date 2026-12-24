// Polls attached to threads (legacy poll / poll_option / poll_result,
// vote_poll.php). The rules are those of every poll (./poll-store); a vote
// here also counts for the thread's trending score.
import type { PollView } from "@hype/contracts/forum";
import { FORUM_SCORE, ForumThreadModel } from "@hype/db";
import { assertNotArchived } from "./archive";
import type { ObjectId } from "./mongo";
import { castVote, loadPollViews } from "./poll-store";
import { findThread, type Viewer } from "./shared";

export type { PollView } from "@hype/contracts/forum";

export async function getPollView(
	pollId: ObjectId | string,
	viewerId?: string
): Promise<PollView | null> {
	const views = await loadPollViews([pollId], viewerId);
	return views.get(String(pollId)) ?? null;
}

/** Cast a vote on the poll of `threadParam` (+1 trending score). */
export const votePoll = (
	viewer: Viewer,
	threadParam: string,
	optionId: string
): Promise<PollView> =>
	castVote(viewer.id, optionId, {
		noPoll: "This thread has no poll.",
		pollOf: async (session) => {
			const thread = await findThread(threadParam, { session });
			assertNotArchived(thread);
			if (thread.pollId) {
				await ForumThreadModel.updateOne(
					{ _id: thread._id },
					{ $inc: { score: FORUM_SCORE.pollVote } },
					{ session }
				);
			}
			return thread.pollId;
		},
	});

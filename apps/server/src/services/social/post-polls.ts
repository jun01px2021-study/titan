// Polls in activity posts (#354). They are the forum's polls with the forum's
// rules (../forum/poll-store); a post only keeps which one is its own. The
// difference: while a poll is open, its votes are sent to those who voted, so
// nobody else can read them out of the page.
import type { PollView } from "@hype/contracts/forum";
import { DELETED } from "@hype/db";
import { castVote, loadPollViews } from "../forum/poll-store";
import type { PostLean } from "./post-fields";
import type { Viewer } from "./viewer";
import { getVisiblePost } from "./visible-post";

/** The poll without its votes, unless the viewer voted or it has ended. */
function asSeen(poll: PollView): PollView {
	return poll.expired || poll.myVote !== null
		? poll
		: {
				...poll,
				options: poll.options.map((option) => ({ ...option, votes: 0 })),
				resultsHidden: true,
			};
}

/** The polls of visible posts as the viewer may see them, by post id. */
export async function loadPostPolls(
	posts: PostLean[],
	viewerId?: string
): Promise<Map<string, PollView>> {
	const withPoll = posts.flatMap((post) =>
		post.pollId && (post.deleted ?? 0) === DELETED.visible
			? [{ pollId: String(post.pollId), postId: String(post._id) }]
			: []
	);
	const polls = await loadPollViews(
		withPoll.map((entry) => entry.pollId),
		viewerId
	);
	return new Map(
		withPoll.flatMap(({ pollId, postId }) => {
			const poll = polls.get(pollId);
			return poll ? [[postId, asSeen(poll)] as const] : [];
		})
	);
}

/** POST /api/social/posts/:id/poll/vote: one vote, for good. */
export const votePostPoll = (
	viewer: Viewer,
	postId: string,
	optionId: string
): Promise<PollView> =>
	castVote(viewer.id, optionId, {
		noPoll: "This post has no poll.",
		pollOf: async () => (await getVisiblePost(postId, viewer, "write")).pollId,
	});

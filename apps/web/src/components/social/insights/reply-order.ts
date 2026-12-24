// The order of replies on a post's page (#790): Top (most liked and
// answered first), Newest or Oldest, and All or only from people you follow.
// Plain functions (unit-tested).
import {
	type CommentThread,
	groupThreads,
} from "@/components/social/comment-threads";
import type { FeedComment } from "@/components/social/types";

export type ReplySort = "top" | "newest" | "oldest";
export type ReplyFilter = "all" | "following";

export const REPLY_SORT_LABEL: Record<ReplySort, string> = {
	newest: "Newest",
	oldest: "Oldest",
	top: "Top",
};

export const REPLY_FILTER_LABEL: Record<ReplyFilter, string> = {
	all: "All",
	following: "Following",
};

/** Without the viewer's own like: a row must not move under the finger. */
const likes = ({ likeCount, liked }: FeedComment) =>
	likeCount - (liked ? 1 : 0);

/** Likes of the comment and its replies, and each reply counts twice. */
const score = ({ comment, replies }: CommentThread) =>
	likes(comment) + replies.reduce((sum, r) => sum + 2 + likes(r), 0);

const time = (c: FeedComment) => Date.parse(c.createdAt);

export function arrangeThreads(
	rows: FeedComment[],
	{
		sort,
		filter,
		following,
		viewerId,
	}: {
		sort: ReplySort;
		filter: ReplyFilter;
		/** Ids of the commenters the viewer follows. */
		following: ReadonlySet<string>;
		viewerId?: string;
	}
): CommentThread[] {
	const by = (c: FeedComment) =>
		following.has(c.author.id) || c.author.id === viewerId;
	const threads = groupThreads(rows).filter(
		(t) => filter === "all" || by(t.comment) || t.replies.some(by)
	);
	if (sort === "oldest") {
		return threads;
	}
	const newest = (a: CommentThread, b: CommentThread) =>
		time(b.comment) - time(a.comment);
	if (sort === "newest") {
		return threads.sort(newest);
	}
	return threads.sort((a, b) => score(b) - score(a) || newest(a, b));
}

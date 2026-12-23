// The replies under a post, under one comment on its own page (#1416), or on a
// page that is no post (#1636). One query for the list, its sort bar and the
// counts, so they share a request.
import type { CommentPageType } from "@hype/contracts/comment-pages";
import type { ReplyRules } from "@hype/contracts/social";
import { api } from "@/lib/api-client";
import { pageCommentsKey } from "@/lib/live/query-keys";
import { livePoll } from "@/lib/query-policy";
import type { FeedComment, ReplyThread } from "./types";

export const COMMENTS_KEY = ["social", "comments"] as const;

/** Without the live stream, a page's comments are asked for this often. */
const PAGE_POLL_MS = 30_000;

/**
 * The thread of a page that is no post, wherever a post's id is asked for:
 * "map/koth_harvest". A post's id has no slash.
 */
export const pageThread = (type: CommentPageType, id: number | string) =>
	`${type}/${encodeURIComponent(String(id))}`;

const isPageThread = (thread: string) => thread.includes("/");

/** Where the comments of a thread are read and written. */
export const commentsPath = (thread: string) =>
	isPageThread(thread)
		? `/api/social/pages/${thread}/comments`
		: `/api/social/posts/${thread}/comments`;

/** `id`: the post, the page's thread, or the comment whose page it is. */
export const commentsKey = (id: string) =>
	isPageThread(id) ? pageCommentsKey(id) : ([...COMMENTS_KEY, id] as const);

export interface CommentsData {
	/** Whom of the writers the viewer follows. */
	following?: string[];
	items: FeedComment[];
	/** Who may reply here and whether replies wait for approval (#788). */
	rules?: ReplyRules;
}

/** `focusId`: only what is below that comment. */
export const commentsQuery = (postId: string, focusId?: string) => ({
	queryFn: async (): Promise<CommentsData> => {
		if (!focusId) {
			return api.get<CommentsData>(commentsPath(postId));
		}
		const { following, replies, rules } = await api.get<ReplyThread>(
			`/api/social/comments/${focusId}`
		);
		return { following, items: replies, rules };
	},
	queryKey: commentsKey(focusId ?? postId),
	// New comments on a page show up without a reload.
	refetchInterval: livePoll<CommentsData>(
		!focusId && isPageThread(postId) ? PAGE_POLL_MS : false
	),
});

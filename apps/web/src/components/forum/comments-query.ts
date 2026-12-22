import type { CommentItem } from "./types";

/** One page of top-level comments (GET /api/forum/threads/:id/comments). */
export interface CommentsData {
	items: CommentItem[];
	nextCursor?: string | null;
	total: number;
}

export const commentsKey = (threadId: string) =>
	["forum", "thread", threadId, "comments"] as const;

export const commentsUrl = (threadId: string) =>
	`/api/forum/threads/${threadId}/comments`;

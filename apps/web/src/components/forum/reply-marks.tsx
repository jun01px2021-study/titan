"use client";

import { createContext, type ReactNode, useContext } from "react";
import { AuthorLiked, PostAuthorBadge } from "@/components/social/author-marks";
import type { CommentItem } from "./types";

/** The thread's author, for the marks on its replies (#529). */
export interface ReplyMarks {
	author: CommentItem["author"];
	/** The viewer wrote the thread: their own like shows at once. */
	viewerIsAuthor: boolean;
}

const ReplyMarksContext = createContext<ReplyMarks | null>(null);

/** The replies section, with the thread author for the marks inside it. */
export function RepliesSection({
	marks,
	children,
}: {
	marks: ReplyMarks;
	children: ReactNode;
}) {
	return (
		<ReplyMarksContext value={marks}>
			<section className="space-y-4">{children}</section>
		</ReplyMarksContext>
	);
}

/** "Author" by the name on a reply the thread's author wrote. */
export function AuthorBadge({ comment }: { comment: CommentItem }) {
	return comment.byThreadAuthor ? <PostAuthorBadge /> : null;
}

/**
 * The thread author's photo with a heart on a reply they liked. `liked` is
 * the viewer's own like: when they wrote the thread, it shows at once.
 */
export function AuthorLikedMark({
	comment,
	liked,
}: {
	comment: CommentItem;
	liked: boolean;
}) {
	const marks = useContext(ReplyMarksContext);
	const authorLiked = marks?.viewerIsAuthor
		? liked
		: Boolean(comment.likedByThreadAuthor);
	if (!marks || comment.byThreadAuthor || !authorLiked) {
		return null;
	}
	return (
		<AuthorLiked
			author={marks.author}
			className="mr-1"
			fresh={!comment.likedByThreadAuthor}
		/>
	);
}

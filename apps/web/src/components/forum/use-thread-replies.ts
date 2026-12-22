"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useComposer } from "@/components/composer/composer-context";
import { requestComposerReply } from "@/components/composer/composer-events";
import type { FeedComment } from "@/components/social/types";
import { moveFocus, scrollBehavior } from "@/lib/a11y";
import { commentsKey } from "./comments-query";
import { REPLY_INPUT_ID } from "./reply-composer";
import { replyComment } from "./reply-source";
import type { CommentItem } from "./types";

/** Answering in a thread, on its page and on the page of one reply (#224). */
export function useThreadReplies(threadId: string, onChanged: () => void) {
	const queryClient = useQueryClient();
	const bar = useComposer();
	const [replyTo, setReplyTo] = useState<FeedComment | null>(null);
	// Written on this visit: shown at once, however deep they are and even
	// when their page of a long thread is not loaded yet.
	const [posted, setPosted] = useState<FeedComment[]>([]);
	const refresh = () => {
		queryClient.invalidateQueries({ queryKey: commentsKey(threadId) });
		onChanged();
	};
	return {
		cancelReply: () => setReplyTo(null),
		mine: new Set(posted.map((c) => c.id)),
		onDeleted: (id: string) => {
			setPosted((list) => list.filter((c) => c.id !== id));
			refresh();
		},
		onEdited: (edited: FeedComment) => {
			setPosted((list) => list.map((c) => (c.id === edited.id ? edited : c)));
			refresh();
		},
		onPosted: (comment: CommentItem) => {
			setPosted((list) => [...list, replyComment(comment, threadId, true)]);
			refresh();
		},
		replyTo,
		/** Opens the reply box. Null: for what the page is about. */
		startReply: (comment: FeedComment | null) => {
			setReplyTo(comment);
			if (bar) {
				requestComposerReply();
				return;
			}
			document
				.querySelector("#reply")
				?.scrollIntoView({ behavior: scrollBehavior(), block: "center" });
			moveFocus(`#${REPLY_INPUT_ID}`);
		},
		/** The loaded replies, and the viewer's new ones that are not in them. */
		withPosted: (loaded: FeedComment[]) => {
			const ids = new Set(loaded.map((c) => c.id));
			return [...loaded, ...posted.filter((c) => !ids.has(c.id))];
		},
	};
}

export type ThreadReplies = ReturnType<typeof useThreadReplies>;

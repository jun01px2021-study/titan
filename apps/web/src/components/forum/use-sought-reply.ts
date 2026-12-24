"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { replyHref } from "./reply-href";
import { type LoadedReplies, loadUntil } from "./unread";

/** A reply the player asked to see. A new object asks again. */
export interface SoughtReply {
	id: string;
}

/**
 * Goes to a reply that may not be loaded yet (#1231): loads the pages down to
 * it and hands it to `onFound`. One too far down opens on its own page.
 */
export function useSoughtReply({
	comments,
	items,
	onEnd,
	onFound,
	sought,
	threadId,
}: {
	comments: LoadedReplies & { fetchNextPage: () => Promise<LoadedReplies> };
	/** The replies on screen. */
	items: readonly { id: string }[];
	/** The search is over, found or not. */
	onEnd: () => void;
	onFound: (reply: SoughtReply) => void;
	sought: SoughtReply | null;
	threadId: string;
}) {
	const router = useRouter();
	const started = useRef<SoughtReply | null>(null);
	useEffect(() => {
		if (!sought) {
			return;
		}
		if (items.some((reply) => reply.id === sought.id)) {
			onFound({ id: sought.id });
			onEnd();
			return;
		}
		if (started.current === sought) {
			return;
		}
		started.current = sought;
		// Found: its page is drawn next, and this effect runs again.
		loadUntil(sought.id, comments, () => comments.fetchNextPage()).then(
			(found) => {
				if (!found) {
					onEnd();
					router.push(replyHref(threadId, sought.id));
				}
			}
		);
	}, [comments, items, onEnd, onFound, router, sought, threadId]);
}

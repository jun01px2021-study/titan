"use client";

import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { type InfiniteData, useInfiniteQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { Num } from "@/components/core/num";
import { MoreSkeleton } from "@/components/site/load-more";
import { SIDE_TITLE } from "@/components/site/section-title";
import { api } from "@/lib/api-client";
import { TAP_AREA } from "@/lib/tap-area";
import { type CommentsData, commentsKey, commentsUrl } from "./comments-query";
import { ReplyComposer } from "./reply-composer";
import { replyHref } from "./reply-href";
import { ReplyList, type ReplyMarks } from "./reply-list";
import { replyComment } from "./reply-source";
import { flatReplies } from "./reply-view";
import { COMMENTS_PAGE_SIZE } from "./types";
import { useThreadReplies } from "./use-thread-replies";

const REPLY_HASH = /^#comment-([a-f0-9]{24})$/;

/**
 * A link to a reply on a later page of a long thread (from a notification or
 * an old link) opens that reply's own page instead.
 */
function useFarReply(threadId: string, loaded: readonly { id: string }[]) {
	const router = useRouter();
	const checked = useRef(false);
	useEffect(() => {
		// biome-ignore lint/suspicious/noUnnecessaryConditions: the first run sets it, a later run reads it
		if (checked.current) {
			return;
		}
		checked.current = true;
		const id = REPLY_HASH.exec(window.location.hash)?.[1];
		if (id && !loaded.some((reply) => reply.id === id)) {
			router.replace(replyHref(threadId, id));
		}
	}, [loaded, router, threadId]);
}

/** "N replies" of a thread, drawn as a post's comments, with the reply box. */
export function ThreadComments({
	threadId,
	initial,
	signedIn,
	canComment,
	archived = false,
	locked,
	onChanged,
	marks,
}: {
	threadId: string;
	initial: CommentsData;
	signedIn: boolean;
	canComment: boolean;
	/** Archived (#451): read-only, says so instead of the lock line. */
	archived?: boolean;
	locked: boolean;
	onChanged: () => void;
	marks: ReplyMarks;
}) {
	const comments = useInfiniteQuery({
		getNextPageParam: (last: CommentsData) => last.nextCursor ?? undefined,
		initialData: {
			pageParams: [undefined],
			pages: [initial],
		} satisfies InfiniteData<CommentsData, string | undefined>,
		initialPageParam: undefined as string | undefined,
		queryFn: ({ pageParam }) =>
			api.get<CommentsData>(commentsUrl(threadId), {
				...(pageParam ? { cursor: pageParam } : {}),
				limit: COMMENTS_PAGE_SIZE,
			}),
		queryKey: commentsKey(threadId),
		staleTime: 15_000,
	});
	const { pages } = comments.data;
	const total = pages.at(-1)?.total ?? initial.total;
	const loaded = pages.flatMap((p) => p.items);
	const all = flatReplies(loaded);
	const replies = useThreadReplies(threadId, onChanged);
	useFarReply(threadId, all);
	const items = replies.withPosted(
		all.map((c) => replyComment(c, threadId, signedIn))
	);
	return (
		<section className="space-y-4">
			<h2 className={SIDE_TITLE}>
				<Num value={total} /> {total === 1 ? "reply" : "replies"}
			</h2>
			{items.length > 0 ? (
				// The pictures line up with the thread above.
				<div className="-mx-4">
					<ReplyList
						canReply={canComment}
						items={items}
						listId={threadId}
						marks={marks}
						replies={replies}
						threadId={threadId}
					/>
				</div>
			) : null}
			{comments.isFetchingNextPage ? (
				<MoreSkeleton
					className="h-16 rounded-xl"
					label="Loading more replies"
				/>
			) : null}
			{comments.hasNextPage && !comments.isFetchingNextPage ? (
				<Button
					className={cn("w-full", TAP_AREA)}
					data-testid="comments-load-more"
					onClick={() => comments.fetchNextPage()}
					variant="outline"
				>
					{`Load more replies (${Math.max(total - loaded.length, 0)} more)`}
				</Button>
			) : null}
			<ReplyComposer
				archived={archived}
				canComment={canComment}
				locked={locked}
				onCancelReply={replies.cancelReply}
				onPosted={replies.onPosted}
				replyTo={replies.replyTo}
				signedIn={signedIn}
				threadId={threadId}
			/>
		</section>
	);
}

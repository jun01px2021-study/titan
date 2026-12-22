"use client";

import { Button } from "@hype/ui/components/button";
import {
	useInfiniteQuery,
	useMutation,
	useQueryClient,
} from "@tanstack/react-query";
import { Trash2Icon } from "lucide-react";
import { QueryState, SkeletonList } from "@/components/site/query-state";
import { SIDE_TITLE } from "@/components/site/section-title";
import { SteamSignInButton } from "@/components/site/steam-sign-in-button";
import { CommentComposer } from "@/components/social/comment-composer";
import { ReplyRow } from "@/components/social/reply-row";
import { useMe } from "@/hooks/use-me";
import { ApiError, api } from "@/lib/api-client";
import { eventCommentsKey } from "@/lib/live/query-keys";
import { livePoll } from "@/lib/query-policy";
import { toast } from "@/lib/toast";
import type { EventComment, EventCommentsPage } from "./types";

/**
 * Discussion thread (oldest first). Polling refetches the loaded pages: new
 * comments appear on the last page, or behind "Load more" once it is full.
 */
export function Comments({ eventId }: { eventId: string }) {
	const { data: me } = useMe();
	const queryClient = useQueryClient();
	const key = eventCommentsKey(eventId);

	const query = useInfiniteQuery({
		getNextPageParam: (lastPage: EventCommentsPage) =>
			lastPage.nextCursor ?? undefined,
		initialPageParam: undefined as string | undefined,
		queryFn: ({ pageParam }) =>
			api.get<EventCommentsPage>(`/api/events/${eventId}/comments`, {
				cursor: pageParam,
			}),
		queryKey: key,
		refetchInterval: livePoll(15_000),
	});
	const items: EventComment[] = [];
	const seen = new Set<string>();
	for (const page of query.data?.pages ?? []) {
		for (const c of page.items) {
			if (!seen.has(c.id)) {
				seen.add(c.id);
				items.push(c);
			}
		}
	}

	const post = useMutation({
		mutationFn: (message: string) =>
			api.post(`/api/events/${eventId}/comments`, { message }),
		onError: (error) =>
			toast.error(error instanceof ApiError ? error.message : "Failed to post"),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: key }),
	});
	const remove = useMutation({
		mutationFn: (id: string) => api.delete(`/api/events/comments/${id}`),
		onSuccess: () => {
			toast.success("Comment deleted");
			queryClient.invalidateQueries({ queryKey: key });
		},
	});

	return (
		<section className="space-y-3">
			<h2 className={`flex items-baseline gap-2 ${SIDE_TITLE}`}>
				Discussion
				{items.length ? (
					<span className="font-normal font-sans text-base text-muted-foreground normal-case tabular-nums">
						{items.length}
					</span>
				) : null}
			</h2>
			<QueryState
				empty={
					<p className="rounded-2xl bg-card p-4 text-muted-foreground text-sm">
						No comments yet. Start the discussion.
					</p>
				}
				error={query.error}
				errorTitle="Couldn't load comments"
				isEmpty={items.length === 0}
				loading={query.isPending}
				onRetry={() => query.refetch()}
				skeleton={<SkeletonList className="h-16 w-full" count={2} />}
			>
				<ul className="space-y-1">
					{items.map((c) => (
						<ReplyRow
							actions={
								c.canDelete ? (
									<Button
										aria-label="Delete comment"
										onClick={() => remove.mutate(c.id)}
										size="icon-sm"
										variant="ghost"
									>
										<Trash2Icon />
									</Button>
								) : null
							}
							author={c.author}
							createdAt={c.createdAt}
							html={c.html}
							id={c.id}
							key={c.id}
						/>
					))}
				</ul>
			</QueryState>
			{query.hasNextPage ? (
				<Button
					disabled={query.isFetchingNextPage}
					onClick={() => query.fetchNextPage()}
					size="sm"
					variant="outline"
				>
					Load more
				</Button>
			) : null}
			{me ? (
				// The feed's reply box, like comments everywhere else (#1365).
				<CommentComposer
					maxLength={4000}
					onSend={(message) => post.mutateAsync(message)}
				/>
			) : (
				<div className="flex flex-wrap items-center gap-3 rounded-2xl bg-card p-4 text-muted-foreground text-sm">
					Sign in via Steam to comment.
					<SteamSignInButton />
				</div>
			)}
		</section>
	);
}

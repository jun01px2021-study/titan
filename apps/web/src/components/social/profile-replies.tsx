"use client";

import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import {
	type InfiniteData,
	useInfiniteQuery,
	useQueryClient,
} from "@tanstack/react-query";

import { QueryView } from "@/components/site/query-state";
import { FeedEnd } from "@/components/social/feed-end";
import { SAMPLE_FEED_COMMENTS } from "@/components/social/social-samples";
import type { FeedPost } from "@/components/social/types";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { type ProfileReply, ProfileReplyItem } from "./profile-reply-item";

interface RepliesPage {
	items: ProfileReply[];
	nextCursor: string | null;
}

const PAGE = 15;

/** Layout only (Skullet measures it while the first page loads; never shown). */
const SAMPLE_REPLIES: ProfileReply[] = SAMPLE_FEED_COMMENTS.slice(0, 4).map(
	(reply, i) => {
		const parent = SAMPLE_FEED_COMMENTS[(i + 2) % SAMPLE_FEED_COMMENTS.length];
		const post: FeedPost = {
			author: parent?.author ?? reply.author,
			canDelete: false,
			canEdit: false,
			canModerate: false,
			canReport: true,
			commentCount: 3 + i,
			createdAt: parent?.createdAt ?? reply.createdAt,
			deleted: 0,
			editedAt: null,
			event: null,
			html: parent?.html ?? reply.html,
			id: `sample-post-${i}`,
			kind: "user",
			likeCount: 2 + i,
			liked: false,
			message: parent?.message ?? reply.message,
			news: null,
			subscribed: false,
		};
		return { post, reply: { ...reply, postId: post.id } };
	}
);

/**
 * A profile's Replies tab (#965): what the player wrote under other people's
 * feed and guild posts, newest first, each under the post it answers. The
 * list loads page by page as the reader nears its end. It is read again when
 * it comes back on screen, so likes and reply counts given on a thread show
 * here after Back.
 */
export function ProfileReplies({ steamId }: { steamId: string }) {
	const me = useMe();
	const queryClient = useQueryClient();
	const key = ["social", "profile-replies", steamId] as const;
	const replies = useInfiniteQuery({
		getNextPageParam: (last: RepliesPage) => last.nextCursor ?? undefined,
		initialPageParam: undefined as string | undefined,
		queryFn: ({ pageParam }) =>
			api.get<RepliesPage>(`/api/social/profiles/${steamId}/replies`, {
				cursor: pageParam,
				limit: PAGE,
			}),
		queryKey: key,
		staleTime: 0,
	});
	const drop = (id: string) =>
		queryClient.setQueryData<InfiniteData<RepliesPage>>(key, (old) =>
			old
				? {
						...old,
						pages: old.pages.map((p) => ({
							...p,
							items: p.items.filter((x) => x.reply.id !== id),
						})),
					}
				: old
		);
	const items = replies.data?.pages.flatMap((p) => p.items) ?? [];
	const viewerId = me.data?.user.id ?? null;
	return (
		<div>
			<QueryView
				data={replies.data ? items : undefined}
				empty={
					<Empty className="border border-dashed">
						<EmptyHeader>
							<EmptyTitle>No replies yet</EmptyTitle>
							<EmptyDescription>
								Replies this player writes on other people's posts show up here.
							</EmptyDescription>
						</EmptyHeader>
					</Empty>
				}
				error={replies.error}
				errorTitle="Couldn't load replies"
				isEmpty={(rows) => rows.length === 0}
				label="Loading replies"
				loading={replies.isPending}
				onRetry={() => replies.refetch()}
				sample={SAMPLE_REPLIES}
			>
				{(rows) => (
					<ul>
						{rows.map((item) => (
							<ProfileReplyItem
								item={item}
								key={item.reply.id}
								onDeleted={() => drop(item.reply.id)}
								viewerId={viewerId}
							/>
						))}
					</ul>
				)}
			</QueryView>
			<FeedEnd
				failed={replies.isFetchNextPageError}
				hasMore={replies.hasNextPage}
				// No "first post" note: the list ends where the replies do.
				hasPosts={false}
				loading={replies.isFetchingNextPage}
				onMore={() => replies.fetchNextPage({ cancelRefetch: false })}
			/>
		</div>
	);
}

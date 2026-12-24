"use client";

import { cn } from "@hype/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";

import { Comments } from "@/components/social/comments";
import { LivePostLike } from "@/components/social/live-post-like";
import { POST_BLEED } from "@/components/social/post-inset";
import type { PostDetailResponse } from "@/components/social/types";
import { api } from "@/lib/api-client";

/**
 * The likes and comments of an update: those of its post in the activity feed,
 * read as the viewer (the page itself is the same for everybody).
 */
export function EntryReactions({
	closed,
	postId,
}: {
	/** An old patch note: its comments stay, no new ones. */
	closed: boolean;
	postId: string;
}) {
	const { data } = useQuery({
		queryFn: () => api.get<PostDetailResponse>(`/api/social/posts/${postId}`),
		queryKey: ["updates", "reactions", postId],
	});
	return (
		<section aria-label="Likes and comments" className="space-y-5">
			<div className="flex min-h-10 justify-center">
				{data ? (
					<LivePostLike
						likeCount={data.post.likeCount}
						liked={data.post.liked}
						postId={postId}
					/>
				) : null}
			</div>
			<div className={cn(POST_BLEED, "[--post-bleed:1rem]")}>
				<Comments
					closed={closed}
					layout="page"
					postAuthor={null}
					postId={postId}
				/>
			</div>
		</section>
	);
}

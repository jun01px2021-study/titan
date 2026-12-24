"use client";

import { LikeButton } from "@/components/social/like-button";
import { useOwnLikes } from "@/components/social/like-cache";
import { useLiveCounts } from "@/components/social/use-live-counts";

/** The big Like under a blog post or patch notes; its count updates by itself (#1567). */
export function LivePostLike({
	liked,
	likeCount,
	postId,
}: {
	liked: boolean;
	likeCount: number;
	postId: string;
}) {
	const own = useOwnLikes({ id: postId, likeCount, liked });
	const live = useLiveCounts<HTMLDivElement>({ id: postId });
	return (
		<div ref={live.row}>
			<LikeButton
				endpoint={`/api/social/posts/${postId}/like`}
				id={postId}
				initialCount={live.counts?.likeCount ?? own.likeCount}
				initialLiked={own.liked}
				size="lg"
			/>
		</div>
	);
}

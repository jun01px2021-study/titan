"use client";

import { LikeButton } from "@/components/social/like-button";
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
	const live = useLiveCounts<HTMLDivElement>({ id: postId });
	return (
		<div ref={live.row}>
			<LikeButton
				endpoint={`/api/social/posts/${postId}/like`}
				initialCount={live.counts?.likeCount ?? likeCount}
				initialLiked={liked}
				onSaved={live.liked}
				size="lg"
			/>
		</div>
	);
}

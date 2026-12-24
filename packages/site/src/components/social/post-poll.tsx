"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useMe } from "@/hooks/use-me";
import { PollBody } from "./poll-body";
import { useApplyEdit } from "./post-edits";
import type { FeedPost } from "./types";

/** A post's poll in its card (#354), under the text. */
export function PostPoll({
	onEdited,
	post,
}: {
	/** The post with the viewer's vote in it. */
	onEdited: (post: FeedPost) => void;
	post: FeedPost;
}) {
	const me = useMe();
	const applyEdit = useApplyEdit();
	const queryClient = useQueryClient();
	const router = useRouter();
	if (!post.poll) {
		return null;
	}
	return (
		<div className="mt-2 space-y-3" data-post-poll="">
			<PollBody
				heading="p"
				onFailed={() => {
					queryClient.invalidateQueries({ queryKey: ["social", "feed"] });
					router.refresh();
				}}
				onVoted={(poll) => {
					const next = { ...post, poll };
					onEdited(next);
					applyEdit(next);
				}}
				poll={post.poll}
				// Until the page knows, no form that turns up late.
				signedIn={me.isPending || Boolean(me.data)}
				voteUrl={`/api/social/posts/${post.id}/poll/vote`}
			/>
		</div>
	);
}

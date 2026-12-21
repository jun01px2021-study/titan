"use client";

import { Alert, AlertDescription } from "@hype/ui/components/alert";
import { Button } from "@hype/ui/components/button";
import {
	Card,
	CardContent,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import { cn } from "@hype/ui/lib/utils";
import { useMutation } from "@tanstack/react-query";
import type { Route } from "next";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Comments } from "@/components/social/comments";
import { POST_MAX_LENGTH } from "@/components/social/composer";
import { errorToast } from "@/components/social/feedback";
import {
	ReplyBar,
	useReplyOrder,
} from "@/components/social/insights/reply-bar";
import { MarkdownEditor } from "@/components/social/markdown-editor";
import { PostCard, postHref } from "@/components/social/post-card";
import type { FeedPost, PostDetailResponse } from "@/components/social/types";
import { api } from "@/lib/api-client";
import { toast } from "@/lib/toast";

/* Only a post's author sees its insights (#790): they load for them alone. */
const ViewsLink = dynamic(
	() =>
		import("@/components/social/insights/post-insights-card").then(
			(m) => m.ViewsLink
		),
	{ ssr: false }
);
const PostInsightsCard = dynamic(
	() =>
		import("@/components/social/insights/post-insights-card").then(
			(m) => m.PostInsightsCard
		),
	{ ssr: false }
);
const PostActivitySheet = dynamic(
	() =>
		import("@/components/social/insights/post-activity").then(
			(m) => m.PostActivitySheet
		),
	{ ssr: false }
);

function EditPost({ post }: { post: FeedPost }) {
	const router = useRouter();
	const [content, setContent] = useState(post.message);
	const save = useMutation({
		mutationFn: () => api.patch(`/api/social/posts/${post.id}`, { content }),
		onError: (error) => errorToast(error),
		onSuccess: () => {
			toast.success("Post updated");
			router.push(postHref(post.id));
			router.refresh();
		},
	});
	return (
		<Card>
			<CardHeader>
				<CardTitle>Edit post</CardTitle>
			</CardHeader>
			<CardContent className="space-y-3">
				<MarkdownEditor
					autoFocus
					maxLength={POST_MAX_LENGTH}
					onChange={setContent}
					rows={6}
					value={content}
				/>
				<div className="flex justify-end gap-2">
					<Button
						nativeButton={false}
						render={<Link href={postHref(post.id)} />}
						variant="ghost"
					>
						Cancel
					</Button>
					<Button
						disabled={!content.trim() || save.isPending}
						onClick={() => save.mutate()}
					>
						Save changes
					</Button>
				</div>
			</CardContent>
		</Card>
	);
}

/**
 * The post on its own page. The views and source links belong to it: they
 * sit right under its action row, on the card's own padding (#1221).
 */
function PagePost({
	post,
	commentCount,
	isAuthor,
}: {
	post: FeedPost;
	commentCount: number;
	isAuthor: boolean;
}) {
	const viewSource = post.kind === "user" && post.deleted === 0;
	return (
		<div>
			<PostCard
				className="hover:bg-transparent"
				pageComments={{ count: commentCount }}
				post={post}
			/>
			{isAuthor || viewSource ? (
				<div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 text-muted-foreground text-xs">
					{isAuthor ? <ViewsLink postId={post.id} /> : null}
					{viewSource ? (
						<Link
							className="hover:underline"
							href={`/activity/${post.id}?source=1` as Route}
						>
							View source
						</Link>
					) : null}
				</div>
			) : null}
		</div>
	);
}

export function PostDetail({
	data,
	mode,
}: {
	data: PostDetailResponse;
	mode: "view" | "edit" | "source";
}) {
	const { post } = data;
	const [commentCount, setCommentCount] = useState(post.commentCount);
	const [activityOpen, setActivityOpen] = useState(false);
	const replyOrder = useReplyOrder(post.id);
	const canComment = post.deleted === 0;
	// Insights are the author's own (#790): canEdit is their visible post.
	const isAuthor = post.canEdit && mode === "view";
	return (
		// One spacing scale (#1221): 16px between the post, the Insights and
		// the comments, 24px between columns. The author sees their Insights in
		// a right column on wide screens and right under the post, before the
		// comments, on iPad and phones (#1156). The second row takes what the
		// Insights need past the post, so no gap opens under the post.
		<div
			className={cn(
				"grid gap-x-6 gap-y-4",
				isAuthor && "xl:grid-cols-[minmax(0,1fr)_280px] xl:grid-rows-[auto_1fr]"
			)}
		>
			<div className="min-w-0 space-y-3">
				{mode === "source" ? (
					<Alert>
						<AlertDescription>
							Viewing the source of this post.{" "}
							<Link className="underline" href={postHref(post.id)}>
								Back to post
							</Link>
						</AlertDescription>
					</Alert>
				) : null}
				{mode === "edit" ? <EditPost post={post} /> : null}
				{mode === "source" ? (
					<pre className="overflow-x-auto whitespace-pre-wrap rounded-lg border bg-muted p-3 font-mono text-xs">
						{post.message}
					</pre>
				) : null}
				{mode === "view" ? (
					<PagePost
						commentCount={commentCount}
						isAuthor={isAuthor}
						post={post}
					/>
				) : null}
			</div>
			{isAuthor ? (
				<aside className="min-w-0 space-y-3 xl:col-start-2 xl:row-span-2 xl:row-start-1">
					<PostInsightsCard postId={post.id} />
					<PostActivitySheet
						onOpenChange={setActivityOpen}
						open={activityOpen}
						post={post}
					/>
				</aside>
			) : null}
			{mode === "view" && canComment ? (
				<div className="min-w-0 space-y-4">
					<ReplyBar
						onActivity={isAuthor ? () => setActivityOpen(true) : undefined}
						order={replyOrder}
					/>
					<Comments
						arrange={replyOrder.arrange}
						layout="page"
						onCountChange={(d) => setCommentCount((n) => Math.max(0, n + d))}
						postAuthor={post.author}
						postId={post.id}
					/>
				</div>
			) : null}
		</div>
	);
}

"use client";

import { plainPlayerName } from "@hype/contracts/colour-codes";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { MessageCircleIcon, SendIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { type ReactNode, type RefObject, useState } from "react";
import { useOpenedOnce } from "@/components/core/lazy-dialog";
import { formatCompact, formatNumberFull } from "@/lib/format";
import { platform } from "@/lib/platform";
import { toast } from "@/lib/toast";
import { ROW_BUTTON, ROW_ICON, ROW_TEXT } from "./action-row";
import { LikeButton, type LikeControl } from "./like-button";
import { postHref } from "./post-href";
import type { FeedPost } from "./types";

/*
 * The action row under every post (#800, #518): Like, Comment and Share as
 * Threads and Instagram draw them. 22px icons in round 36px buttons (44px to
 * a finger), counts at 15px in the text colour, the exact number in each
 * label. The like count is a button of its own that opens the Likes list.
 * The feed, the post page, profiles and the launcher all draw this one row.
 * The quiet look rewrites it as words through `data-post-actions`
 * (site-looks.css).
 */

const PostLikesDialog = dynamic(
	() => import("./post-likes-dialog").then((m) => m.PostLikesDialog),
	{ ssr: false }
);

/** Accessible name of the comments button: the exact count, or "Comments". */
export const commentsLabel = (count: number) => {
	if (count === 0) {
		return "Comments";
	}
	return count === 1 ? "1 comment" : `${formatNumberFull(count)} comments`;
};

/** The phone's share sheet where there is one, else the link is copied. */
async function sharePost(post: Pick<FeedPost, "id" | "author">) {
	const url = `${platform().origin()}${postHref(post.id)}`;
	if (typeof navigator.share === "function") {
		try {
			await navigator.share({
				title: post.author
					? `${plainPlayerName(post.author.name)}'s post`
					: "Post",
				url,
			});
			return;
		} catch (error) {
			// Closing the share sheet is not a failure.
			if ((error as Error).name === "AbortError") {
				return;
			}
		}
	}
	try {
		await navigator.clipboard.writeText(url);
		toast.success("Link copied");
	} catch {
		toast.error("Could not copy the link");
	}
}

export function PostActionRow({
	post,
	commentCount,
	commentsOpen,
	onComment,
	onCommentPointerDown,
	commentButton,
	likeControl,
	className,
	children,
}: {
	post: Pick<FeedPost, "id" | "likeCount" | "liked" | "author">;
	commentCount: number;
	/** Whether the comments are open (not set where the button jumps to them). */
	commentsOpen?: boolean;
	onComment: () => void;
	onCommentPointerDown?: () => void;
	commentButton?: RefObject<HTMLButtonElement | null>;
	likeControl?: RefObject<LikeControl | null>;
	className?: string;
	/** After the actions (an announcement's time and menu). */
	children?: ReactNode;
}) {
	const [likesOpen, setLikesOpen] = useState(false);
	const likesMounted = useOpenedOnce(likesOpen);
	return (
		<div
			className={cn("-ml-2 flex items-center gap-1 text-foreground", className)}
			data-post-actions=""
		>
			<LikeButton
				control={likeControl}
				endpoint={`/api/social/posts/${post.id}/like`}
				initialCount={post.likeCount}
				initialLiked={post.liked}
				onCountClick={() => setLikesOpen(true)}
				size="row"
			/>
			<Button
				aria-expanded={commentsOpen}
				aria-label={commentsLabel(commentCount)}
				className={cn(
					ROW_BUTTON,
					"gap-1.5 px-[7px]",
					commentCount > 0 && "pr-2.5"
				)}
				data-tap=""
				onClick={onComment}
				onPointerDown={onCommentPointerDown}
				ref={commentButton}
				title={commentCount > 0 ? commentsLabel(commentCount) : undefined}
				variant="ghost"
			>
				<MessageCircleIcon className={ROW_ICON} strokeWidth={2} />
				<span data-quiet-word="">reply</span>
				{commentCount > 0 ? (
					<span className={cn(ROW_TEXT, "tabular-nums")}>
						{formatCompact(commentCount)}
					</span>
				) : null}
			</Button>
			<Button
				aria-label="Share"
				className={ROW_BUTTON}
				data-tap=""
				onClick={() => sharePost(post)}
				size="icon-lg"
				title="Share"
				variant="ghost"
			>
				<SendIcon className={ROW_ICON} strokeWidth={2} />
				<span data-quiet-word="">share</span>
			</Button>
			{children}
			{likesMounted ? (
				<PostLikesDialog
					onOpenChange={setLikesOpen}
					open={likesOpen}
					postId={post.id}
				/>
			) : null}
		</div>
	);
}

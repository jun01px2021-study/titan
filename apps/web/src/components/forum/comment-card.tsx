"use client";

import { compactNumber, fullNumber } from "@hype/contracts/number-format";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { useMutation } from "@tanstack/react-query";
import { FlagIcon, ReplyIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { ConfirmDialog } from "@/components/core/confirm-button";
import { RollingNumber } from "@/components/core/micro/rolling-number";
import { RelativeTime } from "@/components/site/relative-time";
import { EditedLabel } from "@/components/social/edit-history";
import { LikeHeart } from "@/components/social/like-heart";
import { ReportContentDialog } from "@/components/support/report-content-dialog";
import {
	HideAgainButton,
	ReportedNotice,
	useReportedFold,
} from "@/components/support/reported-fold";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/error-message";
import { toast } from "@/lib/toast";
import { AuthorChip } from "./author-chip";
import { CommentEditButton } from "./comment-edit";
import { ForumMarkdown } from "./forum-markdown";
import { AuthorBadge, AuthorLikedMark } from "./reply-marks";
import type { CommentItem } from "./types";

/** One comment with its replies: like, reply, edit (#908), report and delete. */
export function CommentCard({
	comment,
	signedIn,
	isReply,
	onReply,
	onChanged,
	onEdited,
}: {
	comment: CommentItem;
	signedIn: boolean;
	isReply?: boolean;
	onReply: (c: CommentItem) => void;
	onChanged: () => void;
	onEdited: (c: CommentItem) => void;
}) {
	const [liked, setLiked] = useState(comment.liked);
	const [likes, setLikes] = useState(comment.likes);
	const like = useMutation({
		mutationFn: (next: boolean) =>
			api.put<{ liked: boolean; likes: number }>(
				`/api/forum/comments/${comment.id}/like`,
				{ liked: next }
			),
		// Shown at once, so the heart fills on the tap, not after the server.
		onMutate: (next) => {
			const previous = { liked, likes };
			setLiked(next);
			setLikes((n) => Math.max(0, n + (next ? 1 : -1)));
			return previous;
		},
		onError: (error, _next, previous) => {
			if (previous) {
				setLiked(previous.liked);
				setLikes(previous.likes);
			}
			toast.error(errorMessage(error));
		},
		onSuccess: (r) => {
			setLiked(r.liked);
			setLikes(r.likes);
		},
	});
	const remove = useMutation({
		mutationFn: () => api.delete(`/api/forum/comments/${comment.id}`),
		onError: (error) => toast.error(errorMessage(error)),
		onSuccess: () => {
			toast.success("Comment deleted.");
			onChanged();
		},
	});
	const fold = useReportedFold(comment.fold);
	const replies =
		comment.replies.length > 0 ? (
			<div className="mb-3 ml-3 rounded-xl bg-tint px-4">
				{comment.replies.map((r) => (
					<CommentCard
						comment={r}
						isReply
						key={r.id}
						onChanged={onChanged}
						onEdited={onEdited}
						onReply={onReply}
						signedIn={signedIn}
					/>
				))}
			</div>
		) : null;
	// Reported (#201): folded until "Show anyway"; its replies still show.
	if (fold.folded && fold.reason) {
		return (
			<article
				className={cn("scroll-mt-20 space-y-2", isReply ? "py-2" : "py-3")}
				id={`comment-${comment.id}`}
			>
				<ReportedNotice onShow={fold.show} reason={fold.reason} />
				{replies}
			</article>
		);
	}
	return (
		<article
			className={cn("group scroll-mt-20 space-y-2", isReply ? "py-2" : "py-3")}
			id={`comment-${comment.id}`}
		>
			<header className="flex items-center gap-2 text-xs">
				<AuthorChip author={comment.author} />
				<AuthorBadge comment={comment} />
				<span className="text-muted-foreground">
					<RelativeTime date={comment.createdAt} withTitle />
					{comment.editedAt ? (
						<>
							{" · "}
							<EditedLabel
								date={comment.editedAt}
								id={comment.id}
								type="reply"
							/>
						</>
					) : null}
				</span>
				{/* Finger-sized (40px) on phones. */}
				<div className="ml-auto flex items-center gap-0.5 text-muted-foreground max-md:[&_button]:min-h-10 max-md:[&_button]:min-w-10">
					<AuthorLikedMark comment={comment} liked={liked} />
					<Button
						aria-label={liked ? "Unlike" : "Like"}
						aria-pressed={liked}
						className={cn("gap-1 px-1.5", liked && "text-foreground")}
						disabled={!signedIn}
						onClick={() => {
							// Not disabled while saving, so the heart's pop isn't dimmed.
							if (!like.isPending) {
								like.mutate(!liked);
							}
						}}
						size="xs"
						variant="ghost"
					>
						<LikeHeart className="size-3.5" liked={liked} />
						<RollingNumber
							format={(n) => (n > 0 ? compactNumber(n) : "")}
							full={(n) => (n > 0 ? fullNumber(n) : "")}
							value={likes}
						/>
					</Button>
					{signedIn ? (
						<Button
							aria-label="Reply"
							onClick={() => onReply(comment)}
							size="icon-xs"
							variant="ghost"
						>
							<ReplyIcon />
						</Button>
					) : null}
					{fold.canHide ? <HideAgainButton onHide={fold.hide} /> : null}
					{signedIn && !comment.canDelete ? (
						<ReportContentDialog
							onReported={fold.reported}
							targetId={comment.id}
							trigger={
								<Button aria-label="Report" size="icon-xs" variant="ghost" />
							}
							type="forum_comment"
						>
							<FlagIcon />
						</ReportContentDialog>
					) : null}
					{comment.canEdit ? (
						<CommentEditButton comment={comment} onEdited={onEdited} />
					) : null}
					{comment.canDelete ? (
						<ConfirmDialog
							confirmLabel="Delete"
							description="Your comment will be removed and will no longer be available for viewing. Are you sure you want to continue?"
							destructive
							onConfirm={() => remove.mutate()}
							title="Delete Comment"
							trigger={
								<Button aria-label="Delete" size="icon-xs" variant="ghost" />
							}
						>
							<Trash2Icon />
						</ConfirmDialog>
					) : null}
				</div>
			</header>
			<ForumMarkdown html={comment.html} />
			{replies}
		</article>
	);
}

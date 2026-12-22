"use client";

// A reply held for the post author's approval (#788): dimmed, "Waiting for
// approval", with Approve and Decline for the author or Withdraw for its writer.
import { plainPlayerName } from "@hype/contracts/colour-codes";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { useMutation } from "@tanstack/react-query";
import { CheckIcon, Trash2Icon, XIcon } from "lucide-react";
import { PostBody } from "@/components/social/photo-stack/post-body";
import { api } from "@/lib/api-client";
import { toast } from "@/lib/toast";
import { AuthorAvatar, AuthorLine } from "./author";
import type { CommentItemProps } from "./comment-item";
import { errorToast } from "./feedback";
import type { FeedComment } from "./types";

/**
 * A reply held for the post author's approval (#788). The author approves
 * or declines it; its writer can take it back. Nobody else sees it.
 */
function HeldActions({
	comment,
	reviewsReplies,
	onApproved,
	onDropped,
}: {
	comment: FeedComment;
	reviewsReplies: boolean;
	onApproved: (comment: FeedComment) => void;
	onDropped: () => void;
}) {
	const approve = useMutation({
		mutationFn: () =>
			api.post<{ comment: FeedComment }>(
				`/api/social/pending-replies/${comment.id}/approve`,
				{}
			),
		onError: (error) => errorToast(error, "Couldn't approve the reply."),
		onSuccess: ({ comment: approved }) => {
			toast.success("Reply approved");
			onApproved(approved);
		},
	});
	const drop = useMutation({
		mutationFn: () => api.delete(`/api/social/pending-replies/${comment.id}`),
		onError: (error) => errorToast(error),
		onSuccess: () => {
			toast.success(reviewsReplies ? "Reply declined" : "Reply withdrawn");
			onDropped();
		},
	});
	const busy = approve.isPending || drop.isPending;
	return (
		<div className="mt-1 -ml-2 flex items-center gap-1">
			{reviewsReplies ? (
				<>
					<Button
						aria-label={`Approve ${plainPlayerName(comment.author.name)}'s reply`}
						disabled={busy}
						onClick={() => approve.mutate()}
						size="xs"
						variant="ghost"
					>
						<CheckIcon className="size-3.5" strokeWidth={2.5} />
						Approve
					</Button>
					<Button
						aria-label={`Decline ${plainPlayerName(comment.author.name)}'s reply`}
						className="text-muted-foreground"
						disabled={busy}
						onClick={() => drop.mutate()}
						size="xs"
						variant="ghost"
					>
						<XIcon className="size-3.5" strokeWidth={2.5} />
						Decline
					</Button>
				</>
			) : (
				<Button
					className="text-muted-foreground"
					disabled={busy}
					onClick={() => drop.mutate()}
					size="xs"
					variant="ghost"
				>
					<Trash2Icon className="size-3.5" />
					Withdraw
				</Button>
			)}
		</div>
	);
}

/** A held reply: dimmed, "Waiting for approval", and its approve controls. */
export function HeldComment({
	comment,
	layout,
	nested = false,
	onDeleted,
	onApproved,
	reviewsReplies = false,
}: CommentItemProps) {
	const page = layout === "page";
	const sheet = layout === "sheet";
	const avatarSize =
		sheet || !(nested || layout === "inline") ? "default" : "sm";
	return (
		<li
			className={cn(
				"flex gap-3 rounded-2xl py-2",
				page && "px-4 py-3",
				sheet && "px-4",
				nested && "pl-0"
			)}
			data-comment=""
			data-comment-id={comment.id}
			data-held=""
		>
			<AuthorAvatar
				author={comment.author}
				className={cn(sheet && "size-7", "opacity-70")}
				size={avatarSize}
			/>
			<div className="min-w-0 flex-1">
				<div
					className={cn(
						"flex min-w-0 flex-wrap items-center gap-1.5 text-muted-foreground",
						sheet ? "text-[13px]" : "text-xs"
					)}
				>
					<AuthorLine author={comment.author} />
					<span aria-hidden="true">·</span>
					<span className="font-medium">Waiting for approval</span>
				</div>
				<PostBody
					className="mt-0.5 opacity-80"
					html={comment.html}
					textClassName={page ? "text-[15px]" : undefined}
				/>
				<HeldActions
					comment={comment}
					onApproved={(approved) => onApproved?.(approved)}
					onDropped={onDeleted}
					reviewsReplies={reviewsReplies}
				/>
			</div>
		</li>
	);
}

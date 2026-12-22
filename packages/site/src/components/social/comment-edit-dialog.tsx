"use client";

// The author changes the text of their comment (#908). A dialog on desktop,
// the bottom drawer on phones; the replaced text stays in the edit history.
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "@/lib/api-client";
import { toast } from "@/lib/toast";
import { COMMENT_MAX_LENGTH } from "./comment-composer-parts";
import { errorToast } from "./feedback";
import { MarkdownEditor } from "./markdown-editor";
import type { FeedComment } from "./types";

function EditForm({
	comment,
	onClose,
	onEdited,
}: {
	comment: FeedComment;
	onClose: () => void;
	onEdited: (comment: FeedComment) => void;
}) {
	const [content, setContent] = useState(comment.message);
	const save = useMutation({
		mutationFn: () =>
			api.patch<{ comment: FeedComment }>(
				`/api/social/comments/${comment.id}`,
				{ content }
			),
		onError: (error) => errorToast(error),
		onSuccess: (result) => {
			toast.success("Comment updated");
			onEdited(result.comment);
			onClose();
		},
	});
	const ready =
		content.trim() !== "" &&
		content.length <= COMMENT_MAX_LENGTH &&
		content !== comment.message;
	return (
		<>
			<MarkdownEditor
				aria-label="Comment"
				autoFocus
				items
				maxLength={COMMENT_MAX_LENGTH}
				onChange={setContent}
				rows={3}
				value={content}
			/>
			<DialogFooter>
				<Button onClick={onClose} variant="ghost">
					Cancel
				</Button>
				<Button
					disabled={!ready || save.isPending}
					onClick={() => save.mutate()}
				>
					{save.isPending ? "Saving…" : "Save"}
				</Button>
			</DialogFooter>
		</>
	);
}

export function CommentEditDialog({
	comment,
	onEdited,
	onOpenChange,
	open,
}: {
	comment: FeedComment;
	onEdited: (comment: FeedComment) => void;
	onOpenChange: (open: boolean) => void;
	open: boolean;
}) {
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-[560px]">
				<DialogHeader>
					<DialogTitle>Edit comment</DialogTitle>
					<DialogDescription>
						Readers can open the earlier versions.
					</DialogDescription>
				</DialogHeader>
				<EditForm
					comment={comment}
					onClose={() => onOpenChange(false)}
					onEdited={onEdited}
				/>
			</DialogContent>
		</Dialog>
	);
}

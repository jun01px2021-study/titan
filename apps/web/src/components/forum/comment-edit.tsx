"use client";

// The pencil of a forum comment (#908): its author, or an admin, changes the
// text in a dialog (the bottom drawer on phones). The replaced text stays in
// the edit history.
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
import { PencilIcon } from "lucide-react";
import { useState } from "react";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/error-message";
import { toast } from "@/lib/toast";
import { MarkdownEditor } from "./markdown-editor";
import type { CommentItem } from "./types";

const MAX_LENGTH = 10_000;

function EditForm({
	comment,
	onClose,
	onEdited,
}: {
	comment: CommentItem;
	onClose: () => void;
	onEdited: (comment: CommentItem) => void;
}) {
	const before = comment.message ?? "";
	const [content, setContent] = useState(before);
	const save = useMutation({
		mutationFn: () =>
			api.patch<{ comment: CommentItem }>(`/api/forum/comments/${comment.id}`, {
				content,
			}),
		onError: (error) => toast.error(errorMessage(error)),
		onSuccess: (result) => {
			toast.success("Comment updated.");
			// The answer holds the comment alone: its replies are the page's.
			onEdited({ ...result.comment, replies: comment.replies });
			onClose();
		},
	});
	const ready =
		content.trim() !== "" && content.length <= MAX_LENGTH && content !== before;
	return (
		<>
			<MarkdownEditor
				aria-label="Comment"
				autoFocus
				maxLength={MAX_LENGTH}
				minRows={4}
				onChange={setContent}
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

export function CommentEditButton({
	comment,
	onEdited,
}: {
	comment: CommentItem;
	onEdited: (comment: CommentItem) => void;
}) {
	const [open, setOpen] = useState(false);
	return (
		<>
			<Button
				aria-haspopup="dialog"
				aria-label="Edit"
				onClick={() => setOpen(true)}
				size="icon-xs"
				variant="ghost"
			>
				<PencilIcon />
			</Button>
			<Dialog onOpenChange={setOpen} open={open}>
				<DialogContent className="sm:max-w-[640px]">
					<DialogHeader>
						<DialogTitle>Edit comment</DialogTitle>
						<DialogDescription>
							Readers can open the earlier versions.
						</DialogDescription>
					</DialogHeader>
					<EditForm
						comment={comment}
						onClose={() => setOpen(false)}
						onEdited={onEdited}
					/>
				</DialogContent>
			</Dialog>
		</>
	);
}

"use client";

import type { Key } from "react";

import type { PictureAttachments } from "@/hooks/use-picture-attachments";

import { CommentBox, CommentBoxActions } from "./comment-box";
import { canSendDraft, pictureProps } from "./comment-composer-parts";
import { COMMENT_MAX_LENGTH } from "./comment-source";
import { MarkdownEditor } from "./markdown-editor";

/**
 * The feed's reply box, the one composer of every comment thread on the site
 * (#1365): your avatar, the minimal editor with its tools (pictures and
 * GIFs, @mentions, emotes, which open as bottom drawers on phones) and the
 * brand pill that sends. The draft lives with the caller.
 */
export function CommentComposerCard({
	autoFocus,
	canSend,
	className,
	compact,
	draft,
	editorKey,
	hasDraft,
	label,
	maxLength = COMMENT_MAX_LENGTH,
	onCancel,
	onChange,
	onSend,
	pending,
	pictures,
	placeholder,
}: {
	autoFocus?: boolean;
	/** Defaults to: words, or pictures that are all there. */
	canSend?: boolean;
	className?: string;
	/** The smaller card of a list under a feed post or in a side column. */
	compact?: boolean;
	draft: string;
	/** The editor takes its text once: a new key starts it on `draft`. */
	editorKey: Key;
	hasDraft: boolean;
	/** The send pill's word ("Comment"). */
	label?: string;
	maxLength?: number;
	onCancel: () => void;
	onChange: (value: string) => void;
	onSend: () => void;
	pending?: boolean;
	pictures: PictureAttachments;
	placeholder: string;
}) {
	return (
		<CommentBox className={className} compact={compact} {...pictures.dropZone}>
			<MarkdownEditor
				actions={
					<CommentBoxActions
						canSend={canSend ?? canSendDraft(draft, pictures)}
						hasDraft={hasDraft}
						label={label}
						onCancel={onCancel}
						onSend={onSend}
						pending={pending}
					/>
				}
				autoFocus={autoFocus}
				items
				key={editorKey}
				minimal
				onChange={onChange}
				placeholder={placeholder}
				rows={1}
				value={draft}
				{...pictureProps(pictures, maxLength)}
			/>
		</CommentBox>
	);
}

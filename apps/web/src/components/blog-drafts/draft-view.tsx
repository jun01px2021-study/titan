import type { BlogDraft } from "@hype/contracts/blog-drafts-schemas";
import { Alert, AlertDescription, AlertTitle } from "@hype/ui/components/alert";
import { Button } from "@hype/ui/components/button";
import Link from "next/link";

import { blogHref } from "@/components/social/content-cards";
import { MarkdownPreview } from "@/components/social/markdown-editor";

import { DeleteDraftButton, TakeBackButton } from "./draft-buttons";
import { DraftEditor } from "./draft-editor";
import { PostBanner } from "./post-banner";

export const canEditDraft = (draft: BlogDraft, writer: boolean): boolean =>
	writer && (draft.status === "draft" || draft.status === "rejected");

/** What staff wrote when they turned the post down. */
function Rejected({ reason, writer }: { reason: string; writer: boolean }) {
	return (
		<Alert>
			<AlertTitle>Staff did not publish this post</AlertTitle>
			<AlertDescription>
				<p className="whitespace-pre-line break-words text-foreground">
					{reason}
				</p>
				{writer ? <p>You can change it and send it again.</p> : null}
			</AlertDescription>
		</Alert>
	);
}

const lockedText = ({ blogPostId, status }: BlogDraft): string => {
	if (status === "review") {
		return "Staff are reading this post. You can't change it while they do.";
	}
	if (status === "published") {
		return blogPostId
			? "This post is on the blog. Ask staff if something in it has to change."
			: "Staff took this post off the blog.";
	}
	return "You are not a writer any more. You can read this draft, but not change it.";
};

/** A post its writer can only read, with what they can still do with it. */
function LockedDraft({ draft }: { draft: BlogDraft }) {
	const { blogPostId, id, status } = draft;
	return (
		<div className="space-y-5">
			<div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-tint p-3">
				<p className="min-w-0 text-sm">{lockedText(draft)}</p>
				{status === "review" ? <TakeBackButton id={id} /> : null}
				{blogPostId ? (
					<Button
						className="pointer-coarse:h-11 max-sm:h-11"
						nativeButton={false}
						render={<Link href={blogHref(blogPostId)} />}
					>
						Read it on the blog
					</Button>
				) : null}
				{status === "draft" || status === "rejected" ? (
					<DeleteDraftButton id={id} />
				) : null}
			</div>
			<article className="space-y-4 rounded-xl bg-card p-4 md:p-5">
				<PostBanner src={draft.banner} />
				<MarkdownPreview content={draft.content} />
			</article>
		</div>
	);
}

/**
 * One of the writer's own posts: the editor while it can change, else its
 * text. The server refuses the same changes, whatever this shows.
 */
export function DraftView({
	draft,
	writer,
}: {
	draft: BlogDraft;
	writer: boolean;
}) {
	return (
		<div className="space-y-5">
			{draft.status === "rejected" && draft.rejectReason ? (
				<Rejected reason={draft.rejectReason} writer={writer} />
			) : null}
			{canEditDraft(draft, writer) ? (
				<DraftEditor draft={draft} />
			) : (
				<LockedDraft draft={draft} />
			)}
		</div>
	);
}

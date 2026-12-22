import type { ReactNode } from "react";
import { ComposerRoot } from "@/components/composer/composer-root";
import { PostDetail } from "@/components/social/post-detail";
import type { PostDetailResponse } from "@/components/social/types";

export type PostMode = "view" | "edit" | "source";

/** The post's mode from its address: ?edit=1 (its author only) or ?source=1. */
export function postMode(
	data: PostDetailResponse,
	query: { edit?: string; source?: string }
): PostMode {
	if (query.edit && data.post.canEdit) {
		return "edit";
	}
	return query.source ? "source" : "view";
}

/** The author and staff see the post's Insights beside it (#790, #1528). */
export const hasInsights = (data: PostDetailResponse, mode: PostMode) =>
	Boolean(data.insights) && mode === "view";

/**
 * One post with its replies and the floating reply bar, in a dialog over
 * the feed (@modal/(.)activity/[id], #175): the same parts and modes as the
 * post page (activity/[id]/page.tsx). `children` go above the post.
 */
export function PostView({
	children,
	data,
	mode,
}: {
	children?: ReactNode;
	data: PostDetailResponse;
	mode: PostMode;
}) {
	return (
		<ComposerRoot
			// Desktop: the author's post column, beside their Insights (#1156),
			// from the width where PostDetail has two columns.
			className={
				hasInsights(data, mode) ? "xl:mr-[calc(280px+1.5rem)]" : undefined
			}
			replyable={
				data.post.deleted === 0 &&
				mode === "view" &&
				// Patch notes are an archive: their comments are closed.
				data.post.kind !== "patch"
			}
			replyTo={data.post.author?.name}
		>
			{children}
			<PostDetail data={data} mode={mode} />
		</ComposerRoot>
	);
}

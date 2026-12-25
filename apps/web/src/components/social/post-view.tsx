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
	Boolean(data.insights) && mode !== "source";

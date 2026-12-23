// How many comments the pages that are no post have (#1636), for the lists and
// cards that show the number: read from the pages' rows, all in one query.
import type { CommentPageType } from "@hype/contracts/comment-pages";
import { PostModel, WITH_PAGE_THREADS } from "@hype/db";

/** Comments by page id; a page without any is not in the map. */
export async function pageCommentCounts(
	type: CommentPageType,
	ids: readonly string[]
): Promise<ReadonlyMap<string, number>> {
	if (ids.length === 0) {
		return new Map();
	}
	const rows = await PostModel.find(
		{ kind: "page", pageId: { $in: ids }, pageType: type },
		"commentCount pageId",
		WITH_PAGE_THREADS
	).lean<{ commentCount?: number; pageId: string }[]>();
	return new Map(rows.map((row) => [row.pageId, row.commentCount ?? 0]));
}

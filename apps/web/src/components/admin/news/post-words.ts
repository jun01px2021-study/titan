// Words for the blog posts of the staff list. Pure, so what a confirm dialog
// promises is unit-tested.
import type { StaffPostRow } from "@hype/contracts/staff-events-news";

export const POSTS_KEY = ["admin", "blog"] as const;

/** What staff call the row: its title. */
export const postName = (row: Pick<StaffPostRow, "title">): string =>
	row.title || "Untitled";

/** The editor page of a blog post. */
export const postEditHref = (row: Pick<StaffPostRow, "id">): string =>
	`/blog/${row.id}/edit`;

/** The `…/state` route of a blog post. */
export const postStatePath = (row: Pick<StaffPostRow, "id">): string =>
	`/api/social/staff/blog/${row.id}/state`;

/** What players will see when a draft is published (said before the confirm). */
export function publishEffect(
	row: Pick<StaffPostRow, "announced" | "publishedBefore">
): string {
	if (!row.publishedBefore) {
		return "Publishing posts it to the feed and announces it. Players can read it right away.";
	}
	const again =
		"Players can read it again and its date becomes today. It is already in the feed, so nothing new is posted there.";
	return row.announced
		? `${again} It was announced before and is not announced again.`
		: again;
}

export const UNPUBLISH_EFFECT =
	"Players can no longer open it and it leaves the public list. The text, the views and the likes are kept, and you can publish it again. There is no delete: this is how a post is taken down.";

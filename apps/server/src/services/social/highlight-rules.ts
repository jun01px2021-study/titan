// Which posts can be highlighted (#345) and whether one is right now, without
// the database: ./posts tells the viewer, ./highlight enforces it.
import { DELETED } from "@hype/db";

import type { PostLean } from "./post-fields";

/** When the running highlight of a visible post ends, null without one. */
export function highlightEnd(post: PostLean, now = new Date()): Date | null {
	const until = post.highlightedUntil;
	return until && until > now && (post.deleted ?? 0) === DELETED.visible
		? until
		: null;
}

/** A post its author wrote for a feed: a guestbook is read by its owner. */
export const isHighlightable = (post: PostLean): boolean =>
	post.kind === "user" &&
	!post.guestbookOfId &&
	(post.deleted ?? 0) === DELETED.visible;

/** Whether the author can buy a highlight for it now. */
export const canHighlight = (post: PostLean, now = new Date()): boolean =>
	isHighlightable(post) &&
	!post.highlightRemovedAt &&
	highlightEnd(post, now) === null;

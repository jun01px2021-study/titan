// Staff bulk actions on forum threads and replies (#1214): POST
// /api/forum/staff/bulk (server: apps/server/src/services/forum/staff-bulk.ts).
// Zod-free: the admin forum lists import these into client components.
import type {
	StaffContentStateFilter,
	StaffThreadStateFilter,
} from "./staff-content";

/** What staff can do to many threads at once ("remove" is the staff delete). */
export const FORUM_THREAD_BULK_ACTIONS = [
	"pin",
	"unpin",
	"lock",
	"unlock",
	"archive",
	"unarchive",
	"move",
	"remove",
	"restore",
] as const;
export type ForumThreadBulkAction = (typeof FORUM_THREAD_BULK_ACTIONS)[number];

/** What staff can do to many replies at once. */
export const FORUM_REPLY_BULK_ACTIONS = ["remove", "restore"] as const;
export type ForumReplyBulkAction = (typeof FORUM_REPLY_BULK_ACTIONS)[number];

/** Actions that ask for a reason (saved in the staff log). */
export const FORUM_BULK_REASON_ACTIONS = ["remove", "restore"] as const;

/** Most threads or replies one bulk action may touch. */
export const FORUM_BULK_MAX = 200;

/** The thread list filter "select all matching" stands for. */
export interface ForumThreadBulkFilter {
	author?: string;
	/** Category id. */
	category?: string;
	q?: string;
	state: StaffThreadStateFilter;
}

/** The reply list filter "select all matching" stands for. */
export interface ForumReplyBulkFilter {
	author?: string;
	q?: string;
	state: StaffContentStateFilter;
	/** Thread id. */
	thread?: string;
}

/** Which rows: picked ids, or every row the filter matches. */
type Target<F> = { filter?: never; ids: string[] } | { filter: F; ids?: never };

export type ForumThreadBulkTarget = Target<ForumThreadBulkFilter>;
export type ForumReplyBulkTarget = Target<ForumReplyBulkFilter>;

export type ForumBulkInput =
	| (ForumThreadBulkTarget & {
			action: ForumThreadBulkAction;
			/** move: the one category the threads end up in. */
			categoryId?: string;
			kind: "threads";
			/** remove and restore. */
			reason?: string;
	  })
	| (ForumReplyBulkTarget & {
			action: ForumReplyBulkAction;
			kind: "replies";
			reason?: string;
	  });

export interface ForumBulkSkip {
	id: string;
	why: string;
}

export interface ForumBulkResult {
	/** Ids the action changed (one staff log row each). */
	changed: string[];
	/** Rows left as they were, with the reason. */
	skipped: ForumBulkSkip[];
}

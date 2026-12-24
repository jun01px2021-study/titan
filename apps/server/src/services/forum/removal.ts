// What the thread and comment deletes share: the fields written on the row
// and the staff log line. A `reason` comes from the staff console only.
import type { StaffThreadPatch } from "@hype/contracts/staff-content";
import { FORUM_DELETED } from "@hype/db";

import type { LogTarget } from "../admin/logs";
import { adminXpForRemoval } from "../admin-xp/hooks-site";
import type { Viewer } from "./shared";

/**
 * `$set` of a soft delete. The date is kept for every delete; the staff
 * member and the reason only for a staff removal (deleted = 2).
 */
export function forumDeletedFields(
	viewer: Viewer,
	deleted: number,
	reason?: string
) {
	const deletedAt = new Date();
	if (deleted !== FORUM_DELETED.admin) {
		return { deleted, deletedAt };
	}
	return {
		deleted,
		deletedAt,
		deletedById: viewer.id,
		...(reason ? { deletedReason: reason } : {}),
	};
}

/**
 * Staff log line of a staff delete: with a reason it came from the staff
 * console, without one from the delete button on the site.
 */
export const forumDeleteAction = (what: string, reason?: string) =>
	reason
		? `removed ${what} (visible -> removed by staff) reason: ${reason}`
		: `deleted ${what}`;

/**
 * What the staff log keeps of a lock, pin, archive or category change, to
 * undo it: the `previous` values. Nothing when nothing changed.
 */
export const threadUpdateLog = (
	id: string,
	previous: StaffThreadPatch
): LogTarget | undefined =>
	Object.keys(previous).length > 0
		? {
				target: `thread:${id}`,
				undo: { id, kind: "thread-update", patch: previous },
			}
		: undefined;

/**
 * After a delete commits: a staff removal (deleted = 2) pays the staff member
 * admin XP once (#1164, services/admin-xp/hooks-site.ts). Never throws.
 */
export async function removalXp(
	viewer: Viewer,
	deleted: number,
	kind: "forum_comment" | "forum_thread",
	doc: { _id: unknown; authorId?: unknown; steamId?: string | null }
): Promise<void> {
	if (deleted !== FORUM_DELETED.admin) {
		return;
	}
	await adminXpForRemoval({
		author: {
			steamId: doc.steamId ?? null,
			userId: doc.authorId ? String(doc.authorId) : null,
		},
		id: String(doc._id),
		kind,
		staffId: viewer.id,
	});
}

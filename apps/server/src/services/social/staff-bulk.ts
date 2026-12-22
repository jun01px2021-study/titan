// Staff bulk actions on activity posts, feed comments and profile comments
// (#1214): remove or restore many, and pin or unpin posts on the home feed.
// POST /api/social/staff/content/bulk. Each row goes through the service of
// its single action (./staff-actions, ./home-pins), so it is checked on its
// own (role, state, pin limit) and leaves its own row in the staff log.
import {
	CONTENT_BULK_MAX,
	type ContentBulkFilter,
	type ContentBulkInput,
	type ContentBulkResult,
} from "@hype/contracts/content-bulk";
import type { StaffContentKind } from "@hype/contracts/staff-content";

import { eachRow } from "../staff-content/bulk";
import {
	StaffContentError,
	type StaffModerator,
} from "../staff-content/shared";
import { setHomePin } from "./home-pins";
import { staffRemoveContent, staffRestoreContent } from "./staff-actions";
import { findStaffContent, matchingContentIds } from "./staff-content";

const bulkSize = (message: string) =>
	new StaffContentError(400, "BULK_SIZE", message);

function pickedIds(ids: string[]): string[] {
	const unique = [...new Set(ids)];
	if (unique.length === 0 || unique.length > CONTENT_BULK_MAX) {
		throw bulkSize(`Pick 1 to ${CONTENT_BULK_MAX} for one action.`);
	}
	return unique;
}

/** "Select all matching": the rows of the list filter, at most the cap. */
async function idsOf(
	kind: StaffContentKind,
	filter: ContentBulkFilter
): Promise<string[]> {
	const ids = await matchingContentIds(
		{ ...filter, kind },
		CONTENT_BULK_MAX + 1
	);
	if (ids.length === 0) {
		throw bulkSize("Nothing matches this filter.");
	}
	if (ids.length > CONTENT_BULK_MAX) {
		throw bulkSize(
			`More than ${CONTENT_BULK_MAX} match. Narrow the search first.`
		);
	}
	return ids;
}

/** Pins or unpins one post; the words of a skip when there is nothing to do. */
async function pinRow(
	actor: StaffModerator,
	id: string,
	pinned: boolean
): Promise<string | null> {
	const doc = await findStaffContent("post", id);
	if (doc && Boolean(doc.homePinnedAt) === pinned) {
		return pinned ? "already pinned" : "not pinned";
	}
	await setHomePin(actor, id, pinned);
	return null;
}

/**
 * Run one staff action on many rows of a kind (`ids`, or every row the list
 * `filter` matches, at most CONTENT_BULK_MAX); each row checked, changed and
 * logged on its own.
 */
export async function bulkContent(
	actor: StaffModerator,
	input: ContentBulkInput
): Promise<ContentBulkResult> {
	const { action, kind } = input;
	const ids = input.ids
		? pickedIds(input.ids)
		: await idsOf(kind, input.filter);
	if (action === "pin" || action === "unpin") {
		return eachRow(ids, (id) => pinRow(actor, id, action === "pin"));
	}
	const run = action === "remove" ? staffRemoveContent : staffRestoreContent;
	return eachRow(ids, async (id) => {
		await run(actor, kind, id, input.reason ?? "");
		return null;
	});
}

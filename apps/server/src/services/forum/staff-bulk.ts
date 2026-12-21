// Staff bulk actions on the forum (#1214): pin, unpin, lock, unlock, archive,
// unarchive, move to one category, remove or restore many threads, and
// remove or restore many replies. POST /api/forum/staff/bulk.
//
// Each row goes through the same service as its single action (./staff-actions),
// so it is checked on its own (role, state) and leaves its own row in the
// staff log. One row that cannot be changed never holds back the rest: the
// answer lists what changed and what was skipped, and why. Rows that are
// already as asked are skipped before the write, so the log stays clean.
import { DomainError } from "@hype/contracts/errors";
import {
	FORUM_BULK_MAX,
	type ForumBulkInput,
	type ForumBulkResult,
	type ForumReplyBulkFilter,
	type ForumThreadBulkAction,
	type ForumThreadBulkFilter,
} from "@hype/contracts/forum-bulk";
import type { StaffThreadPatch } from "@hype/contracts/staff-content";
import {
	FORUM_DELETED,
	FORUM_MAX_TAGS,
	ForumCategoryModel,
	ForumCommentModel,
	ForumThreadModel,
} from "@hype/db";

import {
	deletedFilter,
	STAFF_QUERY_MAX_MS,
	type StaffModerator,
} from "../staff-content/shared";
import { ForumError } from "./errors";
import { type ObjectId, Types } from "./mongo";
import { resolveTagIds } from "./shared";
import {
	staffRemoveReply,
	staffRemoveThread,
	staffRestoreReply,
	staffRestoreThread,
	staffUpdateThread,
} from "./staff-actions";
import { staffReplyFilter, staffThreadFilters } from "./staff-lists";

/** The thread fields the pre-checks read. */
export interface BulkThreadDoc {
	archivedAt?: Date | null;
	deleted?: number | null;
	locked?: boolean | null;
	pinned?: boolean | null;
	tagIds?: unknown[] | null;
}

const bulkSize = (message: string) => new ForumError(400, "BULK_SIZE", message);

const FLAG_ACTIONS = {
	archive: { field: "archived", skip: "already archived", value: true },
	lock: { field: "locked", skip: "already locked", value: true },
	pin: { field: "pinned", skip: "already pinned", value: true },
	unarchive: { field: "archived", skip: "not archived", value: false },
	unlock: { field: "locked", skip: "not locked", value: false },
	unpin: { field: "pinned", skip: "not pinned", value: false },
} as const satisfies Partial<
	Record<
		ForumThreadBulkAction,
		{ field: keyof StaffThreadPatch; skip: string; value: boolean }
	>
>;

type FlagAction = keyof typeof FLAG_ACTIONS;
const isFlag = (a: ForumThreadBulkAction): a is FlagAction => a in FLAG_ACTIONS;

/**
 * Why a thread is left alone before anything is written (null: go ahead).
 * Remove and restore are checked by their own service.
 */
export function threadSkip(
	action: ForumThreadBulkAction,
	t: BulkThreadDoc,
	move?: { id: string; name: string }
): string | null {
	if (action === "remove" || action === "restore") {
		return null;
	}
	if ((t.deleted ?? FORUM_DELETED.none) !== FORUM_DELETED.none) {
		return "removed, restore it first";
	}
	if (action === "move") {
		const ids = (t.tagIds ?? []).map(String);
		return move && ids.length === 1 && ids[0] === move.id
			? `already in ${move.name}`
			: null;
	}
	const flag = FLAG_ACTIONS[action];
	const now =
		flag.field === "archived" ? Boolean(t.archivedAt) : Boolean(t[flag.field]);
	return now === flag.value ? flag.skip : null;
}

const SKIP_WORDS: Record<string, string> = {
	ALREADY_REMOVED: "already removed",
	CANNOT_MODIFY_SELF: "your own",
	COMMENT_NOT_FOUND: "not found",
	NOT_REMOVED: "not removed",
	REMOVED_BY_AUTHOR: "deleted by the author",
	THREAD_NOT_FOUND: "not found",
	THREAD_REMOVED: "removed, restore it first",
};

const TRAILING_DOT = /\.$/;

/** A refused row in a few lower case words ("already removed"). */
export function skipWords(error: DomainError): string {
	const known = SKIP_WORDS[error.code];
	if (known) {
		return known;
	}
	const text = error.message.trim().replace(TRAILING_DOT, "");
	return text.charAt(0).toLowerCase() + text.slice(1);
}

function pickedIds(ids: string[]): string[] {
	const unique = [...new Set(ids)];
	if (unique.length === 0 || unique.length > FORUM_BULK_MAX) {
		throw bulkSize(`Pick 1 to ${FORUM_BULK_MAX} for one action.`);
	}
	return unique;
}

/** At most FORUM_BULK_MAX ids of a filter, or BULK_SIZE. */
function capped(docs: { _id: ObjectId }[], noun: string): string[] {
	if (docs.length === 0) {
		throw bulkSize(`No ${noun} matches this filter.`);
	}
	if (docs.length > FORUM_BULK_MAX) {
		throw bulkSize(
			`More than ${FORUM_BULK_MAX} ${noun}s match. Narrow the search first.`
		);
	}
	return docs.map((d) => String(d._id));
}

/** "Select all matching" on the thread list: its order, at most the cap. */
async function threadsOf(filter: ForumThreadBulkFilter): Promise<string[]> {
	const match = await staffThreadFilters(filter);
	if (!match) {
		return capped([], "thread");
	}
	const docs = await ForumThreadModel.find(match.filters[filter.state])
		.select({ _id: 1 })
		.sort({ lastActivityAt: -1, _id: -1 })
		.limit(FORUM_BULK_MAX + 1)
		.maxTimeMS(STAFF_QUERY_MAX_MS)
		.lean<{ _id: ObjectId }[]>();
	return capped(docs, "thread");
}

/** "Select all matching" on the reply list: newest first, at most the cap. */
async function repliesOf(filter: ForumReplyBulkFilter): Promise<string[]> {
	const match = await staffReplyFilter(filter);
	if (!match) {
		return capped([], "reply");
	}
	const docs = await ForumCommentModel.find({
		...match.base,
		...deletedFilter(filter.state),
	})
		.select({ _id: 1 })
		.sort({ createdAt: -1, _id: -1 })
		.limit(FORUM_BULK_MAX + 1)
		.maxTimeMS(STAFF_QUERY_MAX_MS)
		.lean<{ _id: ObjectId }[]>();
	return capped(docs, "reply");
}

/** Runs `step` for each id in order; a domain error skips that row only. */
async function eachRow(
	ids: string[],
	step: (id: string) => Promise<string | null>
): Promise<ForumBulkResult> {
	const result: ForumBulkResult = { changed: [], skipped: [] };
	for (const id of ids) {
		try {
			// biome-ignore lint/performance/noAwaitInLoops: one row at a time, in order, each with its own transaction
			const skip = await step(id);
			if (skip) {
				result.skipped.push({ id, why: skip });
			} else {
				result.changed.push(id);
			}
		} catch (error) {
			if (!(error instanceof DomainError)) {
				throw error;
			}
			result.skipped.push({ id, why: skipWords(error) });
		}
	}
	return result;
}

/** The category a "move" puts every thread in (checked once). */
async function moveTarget(
	categoryId: string | undefined
): Promise<{ id: string; name: string }> {
	const [id] = await resolveTagIds(
		categoryId ? [categoryId] : [],
		FORUM_MAX_TAGS
	);
	const doc = id
		? await ForumCategoryModel.findById(id)
				.select({ name: 1 })
				.lean<{ name: string }>()
		: null;
	if (!(id && doc)) {
		throw new ForumError(400, "INVALID_TAG", "Pick the category to move to.");
	}
	return { id: String(id), name: doc.name };
}

async function bulkThreads(
	actor: StaffModerator,
	input: Extract<ForumBulkInput, { kind: "threads" }>
): Promise<ForumBulkResult> {
	const move =
		input.action === "move" ? await moveTarget(input.categoryId) : undefined;
	const ids = input.ids ? pickedIds(input.ids) : await threadsOf(input.filter);
	const docs = await ForumThreadModel.find({
		_id: { $in: ids.map((id) => new Types.ObjectId(id)) },
	})
		.select({ archivedAt: 1, deleted: 1, locked: 1, pinned: 1, tagIds: 1 })
		.lean<(BulkThreadDoc & { _id: ObjectId })[]>();
	const byId = new Map(docs.map((d) => [String(d._id), d]));
	const reason = input.reason ?? "";
	const { action } = input;
	return eachRow(ids, async (id) => {
		const doc = byId.get(id);
		if (!doc) {
			return "not found";
		}
		const skip = threadSkip(action, doc, move);
		if (skip) {
			return skip;
		}
		if (action === "remove") {
			await staffRemoveThread(actor, id, reason);
		} else if (action === "restore") {
			await staffRestoreThread(actor, id, reason);
		} else if (action === "move") {
			await staffUpdateThread(actor, id, { tagIds: move ? [move.id] : [] });
		} else if (isFlag(action)) {
			const flag = FLAG_ACTIONS[action];
			await staffUpdateThread(actor, id, { [flag.field]: flag.value });
		}
		return null;
	});
}

/**
 * Run one staff action on many threads or replies (`ids`, or every row the
 * list `filter` matches, at most FORUM_BULK_MAX); each row checked, changed
 * and logged on its own.
 */
export async function bulkForum(
	actor: StaffModerator,
	input: ForumBulkInput
): Promise<ForumBulkResult> {
	if (input.kind === "threads") {
		return bulkThreads(actor, input);
	}
	const ids = input.ids ? pickedIds(input.ids) : await repliesOf(input.filter);
	const reason = input.reason ?? "";
	const run = input.action === "remove" ? staffRemoveReply : staffRestoreReply;
	return eachRow(ids, async (id) => {
		await run(actor, id, reason);
		return null;
	});
}

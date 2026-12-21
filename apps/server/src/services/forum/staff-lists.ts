// Staff console lists of the forum: threads and replies of all players,
// removed ones too, and one thread with its text for review. Every row says
// what the viewer (`actor`) may do with it.

import type {
	StaffPersonRef,
	StaffReplyPage,
	StaffReplyRow,
	StaffReplySort,
	StaffThreadDetail,
	StaffThreadPage,
	StaffThreadRow,
	StaffThreadSort,
	StaffThreadStateFilter,
} from "@hype/contracts/staff-content";
import {
	FORUM_DELETED,
	ForumCategoryModel,
	type ForumComment,
	ForumCommentModel,
	ForumThreadModel,
} from "@hype/db";
import { isoOrNull } from "@hype/db/lib/created-at";
import { pageResult } from "@hype/db/lib/pagination";
import { escapeRegex } from "@hype/db/lib/text";

import {
	deletedFilter,
	loadPeople,
	messageSearch,
	removalFields,
	resolveAuthorFilter,
	STAFF_QUERY_MAX_MS,
	type StaffModerator,
	type StateFilter,
	toAuthor,
} from "../staff-content/shared";
import { commentNotFound, threadNotFound } from "./errors";
import { type ObjectId, Types } from "./mongo";
import { threadHref } from "./notify";
import { type CategoryDoc, findThread, type ThreadDoc } from "./shared";

type Filter = Record<string, unknown>;
export type ReplyDoc = ForumComment & { _id: ObjectId };

const REMOVED = { $in: [FORUM_DELETED.author, FORUM_DELETED.admin] };

/* --------------------------------- threads -------------------------------- */

/** Explicit rows for a page of threads (batched author and category lookups). */
export async function toStaffThreadRows(
	threads: ThreadDoc[],
	actor: StaffModerator
): Promise<StaffThreadRow[]> {
	if (threads.length === 0) {
		return [];
	}
	const tagIds = [
		...new Set(threads.flatMap((t) => (t.tagIds ?? []).map(String))),
	];
	const [people, categories] = await Promise.all([
		loadPeople(threads.flatMap((t) => [t.authorId, t.deletedById])),
		tagIds.length > 0
			? ForumCategoryModel.find({
					_id: { $in: tagIds.map((id) => new Types.ObjectId(id)) },
				}).lean<CategoryDoc[]>()
			: Promise.resolve([] as CategoryDoc[]),
	]);
	const byId = new Map(categories.map((c) => [String(c._id), c]));
	return threads.map((t) => ({
		...removalFields(t, people, actor),
		archivedAt: t.archivedAt ? new Date(t.archivedAt).toISOString() : null,
		author: toAuthor(people, t.authorId),
		categories: (t.tagIds ?? [])
			.map((id) => byId.get(String(id)))
			.filter((c): c is CategoryDoc => Boolean(c))
			.sort((a, b) => a.name.localeCompare(b.name))
			.map((c) => ({ color: c.color ?? "", id: String(c._id), name: c.name })),
		commentCount: t.commentCount ?? 0,
		createdAt: new Date(t.createdAt).toISOString(),
		href: threadHref(t._id),
		id: String(t._id),
		lastActivityAt: new Date(t.lastActivityAt ?? t.createdAt).toISOString(),
		locked: Boolean(t.locked),
		pinned: Boolean(t.pinned),
		title: t.title,
		viewCount: t.viewCount ?? 0,
	}));
}

export interface StaffThreadQuery {
	author?: string;
	/** Category id. */
	category?: string;
	limit: number;
	page: number;
	/** Part of the title, any case. */
	q?: string;
	sort: StaffThreadSort;
	state: StaffThreadStateFilter;
}

const NO_THREAD_COUNTS = {
	all: 0,
	archived: 0,
	locked: 0,
	pinned: 0,
	removed: 0,
};

type SortSpec = Record<string, 1 | -1>;

/**
 * Orders of the thread list. Each has a `{ deleted, <field>, _id }` index on
 * ForumThread, so the default "all" list reads its page straight from it.
 */
const THREAD_SORTS: Record<StaffThreadSort, SortSpec> = {
	activity: { lastActivityAt: -1, _id: -1 },
	newest: { createdAt: -1, _id: -1 },
	replies: { commentCount: -1, _id: -1 },
	views: { viewCount: -1, _id: -1 },
};

/** Orders of the reply list (the `{ deleted, createdAt, _id }` index, either way). */
const REPLY_SORTS: Record<StaffReplySort, SortSpec> = {
	newest: { createdAt: -1, _id: -1 },
	oldest: { createdAt: 1, _id: 1 },
};

const countThreads = (filter: Filter) =>
	ForumThreadModel.countDocuments(filter).maxTimeMS(STAFF_QUERY_MAX_MS).exec();

/**
 * The Mongo match of each state chip for the thread list's category, title
 * search and author (also what a bulk "select all matching" acts on, #1214).
 * Null when the author matches no player.
 */
export async function staffThreadFilters(
	query: Pick<StaffThreadQuery, "author" | "category" | "q">
): Promise<{
	filterAuthor: StaffPersonRef | null;
	filters: Record<StaffThreadStateFilter, Filter>;
} | null> {
	const base: Filter = {};
	let filterAuthor: StaffPersonRef | null = null;
	if (query.author) {
		const author = await resolveAuthorFilter(query.author);
		if (!author) {
			return null;
		}
		base.authorId = author.id;
		filterAuthor = author.person;
	}
	if (query.category) {
		base.tagIds = new Types.ObjectId(query.category);
	}
	const term = query.q?.trim();
	if (term) {
		base.title = { $options: "i", $regex: escapeRegex(term) };
	}
	const visible = { ...base, deleted: FORUM_DELETED.none };
	return {
		filterAuthor,
		filters: {
			all: visible,
			archived: { ...visible, archivedAt: { $exists: true } },
			locked: { ...visible, locked: true },
			pinned: { ...visible, pinned: true },
			removed: { ...base, deleted: REMOVED },
		},
	};
}

/**
 * `GET /api/forum/staff/threads`, most recent activity first unless another
 * `sort` is asked. `all` leaves removed threads out; `pinned`, `locked` and
 * `archived` are visible threads only (few rows, sorted after they are read). The
 * title search is an escaped, case-insensitive substring match (threads are
 * few enough to read; the query still stops after STAFF_QUERY_MAX_MS). The
 * counts follow the category, search and author, so the chips add up.
 */
export async function listStaffThreads(
	query: StaffThreadQuery,
	actor: StaffModerator
): Promise<StaffThreadPage> {
	const { limit, page } = query;
	const match = await staffThreadFilters(query);
	if (!match) {
		return {
			...pageResult([], 0, { limit, page }),
			counts: NO_THREAD_COUNTS,
			filterAuthor: null,
		};
	}
	const { filterAuthor, filters } = match;
	const [all, archived, locked, pinned, removed] = await Promise.all([
		countThreads(filters.all),
		countThreads(filters.archived),
		countThreads(filters.locked),
		countThreads(filters.pinned),
		countThreads(filters.removed),
	]);
	const counts = { all, archived, locked, pinned, removed };
	const total = counts[query.state];
	const docs =
		total === 0
			? []
			: await ForumThreadModel.find(filters[query.state])
					.sort(THREAD_SORTS[query.sort])
					.skip((page - 1) * limit)
					.limit(limit)
					.maxTimeMS(STAFF_QUERY_MAX_MS)
					.lean<ThreadDoc[]>();
	const rows = await toStaffThreadRows(docs, actor);
	return { ...pageResult(rows, total, { limit, page }), counts, filterAuthor };
}

/** One thread row in any state (after a staff action). */
export async function getStaffThreadRow(
	id: string,
	actor: StaffModerator
): Promise<StaffThreadRow> {
	const thread = await findThread(id, { includeDeleted: true });
	const [row] = await toStaffThreadRows([thread], actor);
	if (!row) {
		throw threadNotFound();
	}
	return row;
}

/**
 * `GET /api/forum/staff/threads/:id`: the thread with its text, also when it
 * is removed (the public route hides the text of a removed thread).
 */
export async function getStaffThread(
	id: string,
	actor: StaffModerator
): Promise<StaffThreadDetail> {
	const thread = await findThread(id, { includeDeleted: true });
	const [row] = await toStaffThreadRows([thread], actor);
	if (!row) {
		throw threadNotFound();
	}
	return {
		...row,
		editedAt: isoOrNull(thread.editedAt),
		hasPoll: Boolean(thread.pollId),
		message: thread.message ?? "",
		reactionCount: thread.reactionCount ?? 0,
	};
}

/* --------------------------------- replies -------------------------------- */

/** Explicit rows for a page of replies (batched author and thread lookups). */
export async function toStaffReplyRows(
	docs: ReplyDoc[],
	actor: StaffModerator
): Promise<StaffReplyRow[]> {
	if (docs.length === 0) {
		return [];
	}
	const threadIds = [...new Set(docs.map((d) => String(d.threadId)))];
	const [people, threads] = await Promise.all([
		loadPeople(docs.flatMap((d) => [d.authorId, d.deletedById])),
		ForumThreadModel.find({
			_id: { $in: threadIds.map((id) => new Types.ObjectId(id)) },
		})
			.select({ title: 1 })
			.lean<{ _id: ObjectId; title: string }[]>(),
	]);
	const titles = new Map(threads.map((t) => [String(t._id), t.title]));
	return docs.map((d) => ({
		...removalFields(d, people, actor),
		author: toAuthor(people, d.authorId),
		createdAt: new Date(d.createdAt).toISOString(),
		href: threadHref(d.threadId, d._id),
		id: String(d._id),
		likeCount: d.likeCount ?? 0,
		message: d.message ?? "",
		nested: Boolean(d.parentId),
		thread: {
			id: String(d.threadId),
			title: titles.get(String(d.threadId)) ?? "Unknown thread",
		},
	}));
}

export interface StaffReplyQuery {
	author?: string;
	limit: number;
	page: number;
	q?: string;
	sort: StaffReplySort;
	state: StateFilter;
	/** Thread id: only the replies of this thread. */
	thread?: string;
}

const countReplies = (filter: Filter) =>
	ForumCommentModel.countDocuments(filter).maxTimeMS(STAFF_QUERY_MAX_MS).exec();

/**
 * The Mongo match of the reply list's author, thread and search, without the
 * state (also what a bulk "select all matching" acts on, #1214). Null when
 * the author matches no player.
 */
export async function staffReplyFilter(
	query: Pick<StaffReplyQuery, "author" | "q" | "thread">
): Promise<{
	base: Filter;
	filterAuthor: StaffPersonRef | null;
	windowDays: number | null;
} | null> {
	const base: Filter = {};
	let filterAuthor: StaffPersonRef | null = null;
	if (query.author) {
		const author = await resolveAuthorFilter(query.author);
		if (!author) {
			return null;
		}
		base.authorId = author.id;
		filterAuthor = author.person;
	}
	if (query.thread) {
		base.threadId = new Types.ObjectId(query.thread);
	}
	const search = messageSearch(
		query.q,
		Boolean(base.authorId || base.threadId)
	);
	Object.assign(base, search.filter);
	return { base, filterAuthor, windowDays: search.windowDays };
}

/**
 * `GET /api/forum/staff/replies`, newest first. Replies have no text index:
 * the search is an escaped substring match over one author's or one thread's
 * replies, or over the last SEARCH_WINDOW_DAYS days when neither is given.
 */
export async function listStaffReplies(
	query: StaffReplyQuery,
	actor: StaffModerator
): Promise<StaffReplyPage> {
	const { limit, page } = query;
	const match = await staffReplyFilter(query);
	if (!match) {
		return {
			...pageResult([], 0, { limit, page }),
			counts: { removed: 0, visible: 0 },
			filterAuthor: null,
			searchWindowDays: null,
		};
	}
	const { base, filterAuthor, windowDays } = match;
	const [visible, removed] = await Promise.all([
		countReplies({ ...base, ...deletedFilter("visible") }),
		countReplies({ ...base, ...deletedFilter("removed") }),
	]);
	const total = { all: visible + removed, removed, visible }[query.state];
	const docs =
		total === 0
			? []
			: await ForumCommentModel.find({ ...base, ...deletedFilter(query.state) })
					.sort(REPLY_SORTS[query.sort])
					.skip((page - 1) * limit)
					.limit(limit)
					.maxTimeMS(STAFF_QUERY_MAX_MS)
					.lean<ReplyDoc[]>();
	const rows = await toStaffReplyRows(docs, actor);
	return {
		...pageResult(rows, total, { limit, page }),
		counts: { removed, visible },
		filterAuthor,
		searchWindowDays: windowDays,
	};
}

/** One reply row in any state (after a staff action). */
export async function getStaffReplyRow(
	id: string,
	actor: StaffModerator
): Promise<StaffReplyRow> {
	const doc = await ForumCommentModel.findById(id).lean<ReplyDoc>();
	const [row] = doc ? await toStaffReplyRows([doc], actor) : [];
	if (!row) {
		throw commentNotFound();
	}
	return row;
}

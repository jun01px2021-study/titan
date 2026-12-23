/**
 * One-off data move behind scripts/old-comments-to-pages.ts (#1636): the
 * comments of events, votes, workshop submissions and trades become comments
 * of their page (./page-comments): rows of `social_posts` with the same id
 * under the page's row. The old collections are only read, never written, and
 * nobody is notified.
 *
 * Two passes, both safe to repeat (the same as ./comments-to-posts):
 * - `copy`, while the site still writes to the old collections: makes the new
 *   rows equal to the old ones.
 * - `catch-up`, once after the site switched: `since` is the start of the
 *   last copy. Only what the old side got after it is carried over, and a row
 *   changed on the new side since then wins.
 */
import type { CommentPageType } from "@hype/contracts/comment-pages";
import {
	DELETED,
	mongoose,
	PostModel,
	ReplyModel,
	WITH_PAGE_THREADS,
} from "@hype/db";
import type { AnyBulkWriteOperation, UpdateFilter } from "mongodb";
import { changesTo, type MovePass } from "./comments-to-posts";
import { ensureThread } from "./page-comments";
import { loadPage } from "./page-threads";

type ObjectIdT = mongoose.Types.ObjectId;
type OldRow = Record<string, unknown> & { _id: ObjectIdT };
type Fields = Record<string, unknown>;

const date = (value: unknown): Date | null =>
	value instanceof Date ? value : null;

/** The fields every old comment has: its writer, dates and old number. */
const base = (type: CommentPageType, author: string, steamId: string) =>
	function fieldsOf(row: OldRow): Fields {
		const { legacyId } = row;
		return {
			authorId: row[author],
			createdAt: date(row.createdAt) ?? row._id.getTimestamp(),
			deleted: DELETED.visible,
			kind: "user",
			message: String(row.message ?? ""),
			...(row[steamId] ? { authorSteamId: row[steamId] } : {}),
			// Marks the text as the old site's. A number alone is a feed comment's.
			...(legacyId === undefined || legacyId === null
				? {}
				: { legacyCommentId: `${type}:${String(legacyId)}` }),
		};
	};

/** Why a trade's comment is gone: its author, or a moderator hid or removed it. */
function removalOf(row: OldRow): Fields {
	if (row.deleted) {
		const own = String(row.deletedBy) === String(row.authorId);
		return {
			deleted: own ? DELETED.author : DELETED.admin,
			deletedAt: row.deletedAt,
			deletedById: row.deletedBy,
			deletedReason: row.deletedReason,
		};
	}
	return row.hidden
		? {
				deleted: DELETED.admin,
				deletedAt: row.hiddenAt,
				deletedById: row.hiddenBy,
				deletedReason: row.hiddenReason,
			}
		: {};
}

const tradeBase = base("trade", "authorId", "authorSteamId");

interface Source {
	collection: string;
	fields: (row: OldRow) => Fields;
	/** The field with the id of the page. */
	page: string;
}

const SOURCES = {
	event: {
		collection: "event_comments",
		fields: base("event", "authorId", "steamId"),
		page: "eventId",
	},
	trade: {
		collection: "tf2_trade_comments",
		fields: (row) => ({
			...tradeBase({ ...row, message: row.body }),
			editedAt: row.editedAt,
			...removalOf(row),
		}),
		page: "postId",
	},
	vote: {
		collection: "vote_comments",
		fields: base("vote", "userId", "steamId"),
		page: "voteId",
	},
	workshop: {
		collection: "workshop_comments",
		fields: base("workshop", "userId", "steamId"),
		page: "workshopId",
	},
} as const satisfies Partial<Record<CommentPageType, Source>>;

export type MovedType = keyof typeof SOURCES;
export const MOVED_TYPES = Object.keys(SOURCES) as MovedType[];

export interface MoveTally {
	added: number;
	changed: number;
	/** Pages that get their row in this run. */
	pages: number;
	/** Deleted on the old side since the last copy. */
	removed: number;
}

const BATCH = 500;
const oldRows = (type: MovedType) =>
	mongoose.connection.collection<OldRow>(SOURCES[type].collection);
const newRows = () => mongoose.connection.collection<OldRow>("social_posts");

/** The comment an old row becomes; what it does not have is left out. */
export function commentOf(type: MovedType, row: OldRow): Fields {
	const fields: Fields = SOURCES[type].fields(row);
	return Object.fromEntries(
		Object.entries({
			...fields,
			updatedAt: fields.editedAt ?? fields.createdAt,
		}).filter(([, value]) => value !== undefined && value !== null)
	);
}

const lastChange = (row: Fields): number =>
	Math.max(
		...[row.createdAt, row.deletedAt, row.editedAt].map(
			(value) => date(value)?.getTime() ?? 0
		)
	);

/** Whether the old side of an already moved comment is the one to keep. */
function oldSideWins(comment: Fields, row: Fields, pass: MovePass): boolean {
	if (pass.mode === "copy") {
		return true;
	}
	const since = pass.since.getTime();
	if (lastChange(row) > since) {
		return false;
	}
	// A moderator showing a hidden comment again leaves no date.
	const restored = !comment.deleted && Boolean(row.deleted);
	return restored || lastChange(comment) > since;
}

/** The ids of the rows of these pages; without `write` only those there are. */
async function threadsOf(
	type: MovedType,
	pageIds: readonly string[],
	write: boolean,
	tally: MoveTally,
	known: Map<string, ObjectIdT | null>
): Promise<void> {
	const asked = [...new Set(pageIds)].filter((id) => !known.has(id));
	const found = await PostModel.find(
		{ pageId: { $in: asked }, pageType: type },
		"pageId",
		WITH_PAGE_THREADS
	).lean();
	for (const thread of found) {
		known.set(String(thread.pageId), thread._id);
	}
	for (const id of asked.filter((page) => !known.has(page))) {
		tally.pages += 1;
		// A page that is gone keeps its comments, for nobody to read. A count
		// reads the pages too, so one that can't be read stops it before a copy.
		// biome-ignore lint/performance/noAwaitInLoops: one page after the other
		const page = await loadPage(type, id);
		if (!write) {
			known.set(id, null);
			continue;
		}
		const thread = await ensureThread(type, {
			id,
			ownerId: page?.ownerId ?? null,
		});
		known.set(id, new mongoose.Types.ObjectId(thread));
	}
}

async function moveBatch(
	type: MovedType,
	batch: readonly OldRow[],
	threads: ReadonlyMap<string, ObjectIdT | null>,
	pass: MovePass,
	tally: MoveTally
): Promise<AnyBulkWriteOperation<OldRow>[]> {
	const rows = await newRows()
		.find({ _id: { $in: batch.map((row) => row._id) } })
		.toArray();
	const byId = new Map(rows.map((row) => [String(row._id), row]));
	return batch.flatMap((old): AnyBulkWriteOperation<OldRow>[] => {
		const comment = {
			...commentOf(type, old),
			postId: threads.get(String(old[SOURCES[type].page])),
		};
		const filter = { _id: old._id };
		const row = byId.get(String(old._id));
		if (!row) {
			tally.added += 1;
			const update = {
				$setOnInsert: { ...comment, commentCount: 0, likeCount: 0 },
			} as unknown as UpdateFilter<OldRow>;
			return [{ updateOne: { filter, update, upsert: true } }];
		}
		const update = oldSideWins(comment, row, pass)
			? changesTo(row, comment)
			: null;
		if (!update) {
			return [];
		}
		tally.changed += 1;
		return [{ updateOne: { filter, update: update as UpdateFilter<OldRow> } }];
	});
}

/**
 * Event comments are deleted for good on the old side: a moved one that is
 * gone there since the last copy is removed here too, as by its author.
 */
async function removeGone(
	type: MovedType,
	pass: MovePass,
	write: boolean
): Promise<number> {
	if (pass.mode !== "catch-up") {
		return 0;
	}
	const pages = await PostModel.find(
		{ pageType: type },
		"_id",
		WITH_PAGE_THREADS
	).lean();
	const moved = await ReplyModel.find({
		createdAt: { $lte: pass.since },
		deleted: DELETED.visible,
		postId: { $in: pages.map((page) => page._id) },
	})
		.select("_id")
		.lean();
	const there = await oldRows(type)
		.find({ _id: { $in: moved.map((row) => row._id) } })
		.project<{ _id: ObjectIdT }>({ _id: 1 })
		.toArray();
	const has = new Set(there.map((row) => String(row._id)));
	const gone = moved.filter((row) => !has.has(String(row._id)));
	if (write && gone.length > 0) {
		await ReplyModel.updateMany(
			{ _id: { $in: gone.map((row) => row._id) } },
			{ $set: { deleted: DELETED.author, deletedAt: new Date() } }
		);
	}
	return gone.length;
}

/** Each page's count of visible comments, from its comments. */
async function recount(type: MovedType): Promise<void> {
	const pages = await PostModel.find(
		{ pageType: type },
		"_id",
		WITH_PAGE_THREADS
	).lean();
	const ids = pages.map((page) => page._id);
	const counts = await ReplyModel.aggregate<{ _id: ObjectIdT; n: number }>([
		{ $match: { deleted: DELETED.visible, postId: { $in: ids } } },
		{ $group: { _id: "$postId", n: { $sum: 1 } } },
	]);
	const byId = new Map(counts.map((row) => [String(row._id), row.n]));
	if (ids.length > 0) {
		await PostModel.bulkWrite(
			ids.map((_id) => ({
				updateOne: {
					filter: { _id },
					update: { $set: { commentCount: byId.get(String(_id)) ?? 0 } },
				},
			})),
			{ ordered: false }
		);
	}
}

/** Run one pass over one kind of page. `write: false` counts only. */
export async function movePageComments(
	type: MovedType,
	pass: MovePass,
	write: boolean
): Promise<MoveTally> {
	const tally: MoveTally = { added: 0, changed: 0, pages: 0, removed: 0 };
	const threads = new Map<string, ObjectIdT | null>();
	let after: ObjectIdT | null = null;
	for (;;) {
		// biome-ignore lint/performance/noAwaitInLoops: keyset pages, one after the other
		const batch: OldRow[] = await oldRows(type)
			.find(after ? { _id: { $gt: after } } : {})
			.sort({ _id: 1 })
			.limit(BATCH)
			.toArray();
		const last = batch.at(-1);
		if (!last) {
			break;
		}
		after = last._id;
		const pageIds = batch.map((row) => String(row[SOURCES[type].page]));
		await threadsOf(type, pageIds, write, tally, threads);
		const ops = await moveBatch(type, batch, threads, pass, tally);
		if (write && ops.length > 0) {
			await newRows().bulkWrite(ops, { ordered: false });
		}
	}
	tally.removed = await removeGone(type, pass, write);
	if (write) {
		await recount(type);
	}
	return tally;
}

interface SideCounts {
	authors: number;
	pages: number;
	removed: number;
	rows: number;
	visible: number;
}

const summary = (match: Fields, author: string, page: string, gone: object) => [
	{ $match: match },
	{
		$group: {
			_id: null,
			authors: { $addToSet: `$${author}` },
			pages: { $addToSet: `$${page}` },
			removed: { $sum: { $cond: [gone, 1, 0] } },
			rows: { $sum: 1 },
		},
	},
	{
		$project: {
			_id: 0,
			authors: { $size: "$authors" },
			pages: { $size: "$pages" },
			removed: 1,
			rows: 1,
			visible: { $subtract: ["$rows", "$removed"] },
		},
	},
];

const NONE: SideCounts = {
	authors: 0,
	pages: 0,
	removed: 0,
	rows: 0,
	visible: 0,
};

/** The same counts of the old and the new comments of one kind of page. */
export async function comparePageComments(
	type: MovedType
): Promise<{ new: SideCounts; old: SideCounts }> {
	const threads = await PostModel.find(
		{ pageType: type },
		"_id",
		WITH_PAGE_THREADS
	).lean();
	const author = type === "vote" || type === "workshop" ? "userId" : "authorId";
	const [old, moved] = await Promise.all([
		oldRows(type)
			.aggregate<SideCounts>(
				summary({}, author, SOURCES[type].page, {
					$or: [{ $eq: ["$deleted", true] }, { $eq: ["$hidden", true] }],
				})
			)
			.next(),
		newRows()
			.aggregate<SideCounts>(
				summary(
					{ postId: { $in: threads.map((thread) => thread._id) } },
					"authorId",
					"postId",
					{ $gt: ["$deleted", 0] }
				)
			)
			.next(),
	]);
	return { new: moved ?? NONE, old: old ?? NONE };
}

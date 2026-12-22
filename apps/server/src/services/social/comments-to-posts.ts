/**
 * One-off data move behind scripts/comments-to-posts.ts (#1416): every
 * comment of `social_comments` becomes a reply, a row of `social_posts` with
 * the same id, and every like of `social_comment_likes` becomes a row of
 * `social_post_likes`. The old collections are only read, never written.
 *
 * Two passes, both safe to repeat:
 * - `copy`, while the site still writes to the old collections: makes the new
 *   rows equal to the old ones, so a later run picks up new comments, edits,
 *   removals and likes.
 * - `catch-up`, once after the site switched to the new rows: `since` is the
 *   start of the last copy. Only what the old collections got after it is
 *   carried over, and a row changed on the new side since then wins.
 */
import { mongoose } from "@hype/db";
import type { AnyBulkWriteOperation, UpdateFilter } from "mongodb";

type ObjectIdT = mongoose.Types.ObjectId;

export interface OldComment {
	_id: ObjectIdT;
	authorId: ObjectIdT;
	authorSteamId?: string;
	createdAt: Date;
	deleted?: number;
	deletedAt?: Date;
	deletedById?: ObjectIdT;
	deletedReason?: string;
	editedAt?: Date;
	legacyId?: number | string;
	legacyTextFixedAt?: Date;
	likeCount?: number;
	message?: string;
	postId: ObjectIdT;
	replyToId?: ObjectIdT;
}

interface OldLike {
	_id: ObjectIdT;
	commentId: ObjectIdT;
	createdAt?: Date;
	steamId?: string;
	userId: ObjectIdT;
}

interface NewLike {
	_id: ObjectIdT;
	createdAt?: Date;
	postId: ObjectIdT;
	userId: ObjectIdT;
}

type NewReply = Record<string, unknown> & {
	_id: ObjectIdT;
	createdAt?: Date;
	deleted?: number;
	deletedAt?: Date;
	editedAt?: Date;
};

export type MovePass = { mode: "copy" } | { mode: "catch-up"; since: Date };

export interface MoveCounts {
	likesAdded: number;
	likesRemoved: number;
	repliesAdded: number;
	repliesChanged: number;
}

const BATCH = 500;

const collections = () => ({
	comments: mongoose.connection.collection<OldComment>("social_comments"),
	likes: mongoose.connection.collection<OldLike>("social_comment_likes"),
	newLikes: mongoose.connection.collection<NewLike>("social_post_likes"),
	posts: mongoose.connection.collection<NewReply>("social_posts"),
});

/** Fields a comment may lack; a copy drops them from the reply again. */
const OPTIONAL = [
	"authorSteamId",
	"deletedAt",
	"deletedById",
	"deletedReason",
	"editedAt",
	"legacyTextFixedAt",
	"replyToId",
] as const;

/** The reply a comment becomes, without the fields it does not have. */
export function replyOf(
	comment: OldComment,
	replies: number
): Record<string, unknown> {
	const reply: Record<string, unknown> = {
		authorId: comment.authorId,
		commentCount: replies,
		createdAt: comment.createdAt,
		deleted: comment.deleted ?? 0,
		kind: "user",
		likeCount: comment.likeCount ?? 0,
		message: comment.message ?? "",
		postId: comment.postId,
		updatedAt: comment.editedAt ?? comment.createdAt,
	};
	for (const field of OPTIONAL) {
		if (comment[field] !== undefined && comment[field] !== null) {
			reply[field] = comment[field];
		}
	}
	// Old replies only know the top-level comment they are under.
	if (comment.replyToId) {
		reply.inReplyToId = comment.replyToId;
	}
	// `legacyId` is unique per collection and belongs to the posts there.
	if (comment.legacyId !== undefined && comment.legacyId !== null) {
		reply.legacyCommentId = comment.legacyId;
	}
	return reply;
}

const same = (a: unknown, b: unknown): boolean =>
	a instanceof Date && b instanceof Date
		? a.getTime() === b.getTime()
		: String(a) === String(b);

/** The fields to set and to drop so `row` equals `reply`; null when it does. */
export function changesTo(
	row: Record<string, unknown>,
	reply: Record<string, unknown>
) {
	const set = Object.fromEntries(
		Object.entries(reply).filter(
			([key, value]) => !(key in row && same(row[key], value))
		)
	);
	const unset = Object.fromEntries(
		[...OPTIONAL, "inReplyToId"]
			.filter((key) => key in row && !(key in reply))
			.map((key) => [key, ""])
	);
	const changed = Object.keys(set).length + Object.keys(unset).length > 0;
	return changed
		? {
				...(Object.keys(set).length > 0 ? { $set: set } : {}),
				...(Object.keys(unset).length > 0 ? { $unset: unset } : {}),
			}
		: null;
}

const time = (date?: Date | null) => date?.getTime() ?? 0;
const lastChange = (row: {
	createdAt?: Date;
	deletedAt?: Date;
	editedAt?: Date;
}) => Math.max(time(row.createdAt), time(row.deletedAt), time(row.editedAt));

/** Whether the old side of an already moved comment is the one to keep. */
function oldSideWins(
	comment: OldComment,
	row: NewReply,
	pass: MovePass
): boolean {
	if (pass.mode === "copy") {
		return true;
	}
	const since = pass.since.getTime();
	if (lastChange(row) > since) {
		return false;
	}
	const restored = !comment.deleted && Boolean(row.deleted);
	return restored || lastChange(comment) > since;
}

/** Visible replies per top-level comment. */
async function replyCounts(): Promise<Map<string, number>> {
	const rows = await collections()
		.comments.aggregate<{ _id: ObjectIdT; n: number }>([
			{ $match: { deleted: { $in: [0, null] }, replyToId: { $ne: null } } },
			{ $group: { _id: "$replyToId", n: { $sum: 1 } } },
		])
		.toArray();
	return new Map(rows.map((row) => [String(row._id), row.n]));
}

async function moveReplies(
	batch: OldComment[],
	counts: Map<string, number>,
	pass: MovePass,
	write: boolean,
	tally: MoveCounts
): Promise<void> {
	const { posts } = collections();
	const rows = await posts
		.find({ _id: { $in: batch.map((comment) => comment._id) } })
		.toArray();
	const byId = new Map(rows.map((row) => [String(row._id), row]));
	const ops = batch.flatMap((comment): AnyBulkWriteOperation<NewReply>[] => {
		const reply = replyOf(comment, counts.get(String(comment._id)) ?? 0);
		const row = byId.get(String(comment._id));
		if (!row) {
			tally.repliesAdded += 1;
			return [
				{
					updateOne: {
						filter: { _id: comment._id },
						update: { $setOnInsert: reply } as UpdateFilter<NewReply>,
						upsert: true,
					},
				},
			];
		}
		const update = oldSideWins(comment, row, pass)
			? changesTo(row, reply)
			: null;
		if (!update) {
			return [];
		}
		tally.repliesChanged += 1;
		return [
			{
				updateOne: {
					filter: { _id: comment._id },
					update: update as UpdateFilter<NewReply>,
				},
			},
		];
	});
	if (write && ops.length > 0) {
		await posts.bulkWrite(ops, { ordered: false });
	}
}

async function moveLikes(
	batch: OldComment[],
	pass: MovePass,
	write: boolean,
	tally: MoveCounts
): Promise<void> {
	const { likes, newLikes } = collections();
	const ids = batch.map((comment) => comment._id);
	const [before, after] = await Promise.all([
		likes.find({ commentId: { $in: ids } }).toArray(),
		newLikes.find({ postId: { $in: ids } }).toArray(),
	]);
	const keyOf = (id: ObjectIdT, userId: ObjectIdT) => `${id}:${userId}`;
	const had = new Set(before.map((like) => keyOf(like.commentId, like.userId)));
	const has = new Set(after.map((like) => keyOf(like.postId, like.userId)));
	const since = pass.mode === "catch-up" ? pass.since.getTime() : null;
	const added = before.filter(
		(like) =>
			!has.has(keyOf(like.commentId, like.userId)) &&
			(since === null || time(like.createdAt) > since)
	);
	// Taken back on the old side. After the switch a newer like is a new one.
	const removed = after.filter(
		(like) =>
			!had.has(keyOf(like.postId, like.userId)) &&
			(since === null || time(like.createdAt) <= since)
	);
	tally.likesAdded += added.length;
	tally.likesRemoved += removed.length;
	if (!write) {
		return;
	}
	if (added.length > 0) {
		await newLikes.bulkWrite(
			added.map((like) => ({
				updateOne: {
					filter: { postId: like.commentId, userId: like.userId },
					update: {
						$setOnInsert: {
							_id: like._id,
							createdAt: like.createdAt ?? new Date(0),
							...(like.steamId ? { steamId: like.steamId } : {}),
						},
					},
					upsert: true,
				},
			})),
			{ ordered: false }
		);
	}
	if (removed.length > 0) {
		await newLikes.deleteMany({
			_id: { $in: removed.map((like) => like._id) },
		});
	}
}

/** Run one pass. `write: false` counts what it would do. */
export async function moveComments(
	pass: MovePass,
	write: boolean
): Promise<MoveCounts> {
	const tally: MoveCounts = {
		likesAdded: 0,
		likesRemoved: 0,
		repliesAdded: 0,
		repliesChanged: 0,
	};
	const counts = await replyCounts();
	let after: ObjectIdT | null = null;
	for (;;) {
		// biome-ignore lint/performance/noAwaitInLoops: keyset pages, one after the other
		const batch: OldComment[] = await collections()
			.comments.find(after ? { _id: { $gt: after } } : {})
			.sort({ _id: 1 })
			.limit(BATCH)
			.toArray();
		const last = batch.at(-1);
		if (!last) {
			return tally;
		}
		after = last._id;
		await moveReplies(batch, counts, pass, write, tally);
		await moveLikes(batch, pass, write, tally);
	}
}

interface SideCounts {
	authors: number;
	likes: number;
	likesOnReplies: number;
	removed: number;
	rows: number;
	threads: number;
	visible: number;
}

const summary = (match: Record<string, unknown>) => [
	{ $match: match },
	{
		$group: {
			_id: null,
			authors: { $addToSet: "$authorId" },
			likes: { $sum: { $ifNull: ["$likeCount", 0] } },
			removed: { $sum: { $cond: [{ $gt: ["$deleted", 0] }, 1, 0] } },
			rows: { $sum: 1 },
			threads: { $addToSet: "$postId" },
		},
	},
	{
		$project: {
			authors: { $size: "$authors" },
			likes: 1,
			removed: 1,
			rows: 1,
			threads: { $size: "$threads" },
		},
	},
];

/** Rows of `likes` whose `link` is a row of `parents` that is a reply. */
const linkedLikes = (from: string, link: string, parentMatch: object) => [
	{
		$lookup: {
			as: "parent",
			foreignField: "_id",
			from,
			localField: link,
			pipeline: [{ $match: parentMatch }, { $project: { _id: 1 } }],
		},
	},
	{ $match: { "parent.0": { $exists: true } } },
	{ $count: "n" },
];

type Summary = Omit<SideCounts, "likesOnReplies" | "visible">;

const sideOf = (row: Summary | null, likes?: { n: number } | null) => ({
	authors: row?.authors ?? 0,
	likes: row?.likes ?? 0,
	likesOnReplies: likes?.n ?? 0,
	removed: row?.removed ?? 0,
	rows: row?.rows ?? 0,
	threads: row?.threads ?? 0,
	visible: (row?.rows ?? 0) - (row?.removed ?? 0),
});

/** The same counts of both sides, to compare before and after a run. */
export async function compareSides(): Promise<{
	comments: SideCounts;
	replies: SideCounts;
}> {
	const { comments, likes, newLikes, posts } = collections();
	const isReply = { postId: { $exists: true } };
	const [oldRows, newRows, oldLikes, replyLikes] = await Promise.all([
		comments.aggregate<Summary>(summary({})).next(),
		posts.aggregate<Summary>(summary(isReply)).next(),
		likes
			.aggregate<{ n: number }>(linkedLikes("social_comments", "commentId", {}))
			.next(),
		newLikes
			.aggregate<{ n: number }>(linkedLikes("social_posts", "postId", isReply))
			.next(),
	]);
	return {
		comments: sideOf(oldRows, oldLikes),
		replies: sideOf(newRows, replyLikes),
	};
}

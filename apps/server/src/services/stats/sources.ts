// Aggregation helpers over other packages' models (social, forum, casino, …).
// Stats only reads these collections; every query uses the owning package's
// real field names so a rename is a type/test failure, not a silent zero.
import type { mongoose } from "@hype/db";

type ObjectId = mongoose.Types.ObjectId;

/** Anything with Model#aggregate (every Mongoose model). */
export type Aggregatable = Pick<
	mongoose.Model<unknown>,
	"aggregate" | "collection"
>;

/**
 * Visible rows of posts, comments, forum threads and forum comments
 * (`deleted`: 0 visible, 1 deleted by the author, 2 deleted by staff).
 * Legacy load_statistics.php / activity.php counted `deleted = 0`.
 */
export const NOT_DELETED = { deleted: { $in: [0, null] } } as const;

/** Parent ids one read asks for. */
const PARENT_CHUNK = 10_000;
/** Rows a cursor's reply holds (on the aggregate: every reply, #2032). */
const LINK_BATCH = 5000;

/** A child collection (likes, subscriptions, reactions) pointing at a parent with an author. */
export interface LinkSpec {
	child: Aggregatable;
	/** Child field holding the parent's _id (e.g. `postId`). */
	link: string;
	parent: Aggregatable;
	/** Which rows of the parent collection count (posts and replies share one). */
	parentMatch?: Record<string, unknown>;
}

/** One user's child rows, as the parent of each (a parent once per row). */
export interface GivenLinks {
	_id: unknown;
	parents: (ObjectId | null)[];
}

/**
 * Which of `ids` are visible parents. One read by `_id` for each 10,000 ids:
 * joining the parent to every child row instead took 5 s for the 18,000 likes
 * of one board (#1459). On the collection itself, not the model, whose hooks
 * leave out guild-only posts and reposts: a like on one still counts.
 */
async function visibleParents(
	spec: LinkSpec,
	ids: readonly ObjectId[]
): Promise<Set<string>> {
	const visible = new Set<string>();
	for (let start = 0; start < ids.length; start += PARENT_CHUNK) {
		// biome-ignore lint/performance/noAwaitInLoops: one bounded read at a time
		const rows = await spec.parent.collection
			.find(
				{
					...NOT_DELETED,
					...spec.parentMatch,
					_id: { $in: ids.slice(start, start + PARENT_CHUNK) },
				},
				{ projection: { _id: 1 } }
			)
			.toArray();
		for (const row of rows) {
			visible.add(String(row._id));
		}
	}
	return visible;
}

const toCounts = (rows: { _id: unknown; n: number }[]) => {
	const counts = new Map<string, number>();
	for (const r of rows) {
		if (r._id !== null && r._id !== undefined) {
			counts.set(String(r._id), r.n);
		}
	}
	return counts;
};

/** COUNT(child JOIN parent WHERE parent visible). */
export async function countLinkedTotal(spec: LinkSpec): Promise<number> {
	const children = spec.child
		.aggregate([
			{ $group: { _id: `$${spec.link}`, n: { $sum: 1 } } },
			{ $match: { _id: { $ne: null } } },
		])
		.allowDiskUse(true)
		.option({ batchSize: LINK_BATCH })
		.cursor<{ _id: ObjectId; n: number }>();
	let total = 0;
	let held: { _id: ObjectId; n: number }[] = [];
	const countHeld = async () => {
		const visible = await visibleParents(
			spec,
			held.map((row) => row._id)
		);
		for (const row of held) {
			total += visible.has(String(row._id)) ? row.n : 0;
		}
		held = [];
	};
	for await (const row of children) {
		held.push(row);
		if (held.length >= PARENT_CHUNK) {
			await countHeld();
		}
	}
	await countHeld();
	return total;
}

/**
 * The child rows given by each of `userIds` (child `userId`), on visible
 * parents or not: `countGiven` counts them. Apart, so that likes are read once
 * for posts and for comments.
 */
export function givenLinks(
	{ child, link }: Pick<LinkSpec, "child" | "link">,
	userIds: ObjectId[]
): Promise<GivenLinks[]> {
	return child
		.aggregate<GivenLinks>([
			{ $match: { userId: { $in: userIds } } },
			{ $group: { _id: "$userId", parents: { $push: `$${link}` } } },
		])
		.exec();
}

/** How many of each user's `given` rows are on visible parents → Map<userId, n>. */
export async function countGiven(
	spec: LinkSpec,
	given: readonly GivenLinks[]
): Promise<Map<string, number>> {
	const ids = new Map<string, ObjectId>();
	for (const { parents } of given) {
		for (const id of parents) {
			if (id) {
				ids.set(String(id), id);
			}
		}
	}
	const visible = await visibleParents(spec, [...ids.values()]);
	return toCounts(
		given
			.map(({ _id, parents }) => ({
				_id,
				n: parents.filter((id) => visible.has(String(id))).length,
			}))
			.filter((row) => row.n > 0)
	);
}

/** Child rows given by each of `userIds` (child `userId`) on visible parents → Map<userId, n>. */
export const countLinkedGiven = async (
	spec: LinkSpec,
	userIds: ObjectId[]
): Promise<Map<string, number>> =>
	countGiven(spec, await givenLinks(spec, userIds));

/**
 * Child rows received on visible parents authored by each of `userIds`
 * (parent `authorId`), excluding the author's own → Map<authorId, n>.
 * (Legacy activity.php counted only self-likes here, a bug.)
 */
export async function countLinkedReceived(
	spec: LinkSpec,
	userIds: ObjectId[]
): Promise<Map<string, number>> {
	// From the authors' own rows (indexed), never from every like on the site:
	// that read 28,000 likes for each board and took up to 20 s (#1467). Their
	// children in one indexed read for each 10,000 rows, not in one join per row
	// (#1459).
	const parents = await spec.parent
		.aggregate<{ _id: ObjectId; authorId: ObjectId }>([
			{
				$match: {
					...NOT_DELETED,
					...spec.parentMatch,
					authorId: { $in: userIds },
				},
			},
			{ $project: { authorId: 1 } },
		])
		.option({ batchSize: LINK_BATCH });
	const authors = new Map(
		parents.map((row) => [String(row._id), String(row.authorId)])
	);
	const counts = new Map<string, number>();
	for (let start = 0; start < parents.length; start += PARENT_CHUNK) {
		const ids = parents
			.slice(start, start + PARENT_CHUNK)
			.map((row) => row._id);
		// biome-ignore lint/performance/noAwaitInLoops: one bounded read at a time
		const children = await spec.child
			.aggregate<Record<string, unknown>>([
				{ $match: { [spec.link]: { $in: ids } } },
				// Only fields of the {link, …, userId} index: no document is read.
				{ $project: { _id: 0, [spec.link]: 1, userId: 1 } },
			])
			.option({ batchSize: LINK_BATCH });
		for (const row of children) {
			const author = authors.get(String(row[spec.link]));
			if (author && author !== String(row.userId)) {
				counts.set(author, (counts.get(author) ?? 0) + 1);
			}
		}
	}
	return counts;
}

/** COUNT(*) WHERE `field` ∈ userIds AND extra, grouped by `field` → Map<userId, n>. */
export async function countByUserField(
	model: Aggregatable,
	field: string,
	userIds: ObjectId[] | null,
	extra: Record<string, unknown> = {}
): Promise<Map<string, number>> {
	return toCounts(
		await model.aggregate<{ _id: unknown; n: number }>([
			{
				$match: {
					...extra,
					...(userIds ? { [field]: { $in: userIds } } : {}),
				},
			},
			{ $group: { _id: `$${field}`, n: { $sum: 1 } } },
		])
	);
}

/** SUM(`expr`) over the rows matching `match` (0 when none). */
export async function sumWhere(
	model: Aggregatable,
	expr: unknown,
	match: Record<string, unknown> = {}
): Promise<number> {
	const [row] = await model.aggregate<{ n: number }>([
		{ $match: match },
		{ $group: { _id: null, n: { $sum: expr } } },
	]);
	return row?.n ?? 0;
}

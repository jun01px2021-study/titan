// Moves the old patch notes and the in-game news into the one list of updates
// (#1962). Safe to run again: a row that is there already is written again only
// when its old record changed after the move.
//
// Quiet on purpose. It writes to `updates` and nothing else: no notification,
// mail, Discord post, chat line or activity post. News that has started counts
// as told in chat, and `movedAt` keeps a moved row out of the unread counters
// (services/whats-new/more-lists.ts). The old collections stay as they are, so
// a move can always be checked against them.
import { UPDATE_BODY_FORMAT } from "@hype/contracts/updates-limits";
import {
	PatchModel,
	PostModel,
	ServerNewsModel,
	UpdateEntryModel,
} from "@hype/db";

import { isPublished } from "../social/content-common";
import { refKey } from "../social/post-refs";
import { clip } from "./bbcode/convert";
import { escapeMarkdown } from "./bbcode/markdown";
import { hypeMajor } from "./classify";
import { freeSlug } from "./slug";
import { markdownSummary } from "./summary";

export interface MoveCounts {
	created: number;
	/** Rows of old records that were deleted after an earlier run. */
	hidden: number;
	/** Rows written again, or a patch note's row that got its own text. */
	refreshed: number;
	total: number;
	unchanged: number;
}

export interface MoveResult {
	gameNews: MoveCounts;
	/** Old records without a moved row, by id. Empty after a real run. */
	missing: string[];
	patches: MoveCounts;
	/** The activity posts that carry the likes of the patch notes. */
	posts: { comments: number; likes: number; linked: number; unlinked: number };
}

const counts = (total: number): MoveCounts => ({
	created: 0,
	hidden: 0,
	refreshed: 0,
	total,
	unchanged: 0,
});

const SAFE_COVER_RE = /^(https:\/\/|\/(?!\/))\S+$/;
const URL_RE = /(https?:\/\/\S+)/;
const SPACES_RE = /\s+/g;

const cover = (banner: string | null | undefined, alt: string) =>
	banner && SAFE_COVER_RE.test(banner) ? { alt, url: banner } : null;

const textBody = (text: string) =>
	text.trim() ? { format: UPDATE_BODY_FORMAT, text } : null;

/** "Patch 4.2: Harvest Moon"; a title that already names the patch is kept. */
function patchTitle(number: string, name: string | undefined): string {
	if (!name) {
		return `Patch ${number}`;
	}
	return name.toLowerCase().startsWith(`patch ${number}`.toLowerCase())
		? name
		: `Patch ${number}: ${name}`;
}

/** Plain in-game text as Markdown that reads the same; links keep working. */
const plainToMarkdown = (text: string): string =>
	text
		.replaceAll("\r", "")
		.split(URL_RE)
		.map((part, i) => (i % 2 === 1 ? part : escapeMarkdown(part)))
		.join("");

/** The rows an earlier run (or the old sweep) left, by the id of their record. */
async function rowsOf(kind: "hype-patches" | "in-game") {
	const rows = await UpdateEntryModel.find({ "source.kind": kind })
		.select("feedPostId hidden movedAt source.id staffEditedAt viewCount")
		.lean();
	return new Map(rows.map((row) => [row.source.id, row]));
}
type OldRows = Awaited<ReturnType<typeof rowsOf>>;
type OldRow = NonNullable<ReturnType<OldRows["get"]>>;

/** Staff changed it here, or it moved and the old record is as it was then. */
const upToDate = (row: OldRow, changedAt: Date | null | undefined): boolean =>
	Boolean(row.staffEditedAt) ||
	(Boolean(row.movedAt) &&
		(changedAt?.getTime() ?? 0) <= (row.movedAt?.getTime() ?? 0));

/** Staff deleted the record after an earlier run: its row goes out of sight. */
async function hideGone(rows: OldRows, write: boolean, tally: MoveCounts) {
	const gone = [...rows.values()].filter((row) => row.movedAt && !row.hidden);
	tally.hidden = gone.length;
	if (write && gone.length > 0) {
		await UpdateEntryModel.updateMany(
			{ _id: { $in: gone.map((row) => row._id) } },
			{ $set: { hidden: true } },
			{ timestamps: false }
		);
	}
}

/**
 * Write one record's change: over its row, or as a new row under a free slug
 * (two posts of one title and day get -2, -3) with what only a new row gets.
 */
async function store(
	change: ReturnType<typeof patchChange> | ReturnType<typeof newsFields>,
	row: OldRow | undefined,
	tally: MoveCounts,
	write: boolean,
	onlyNew: Record<string, unknown>
) {
	if (!change) {
		tally.unchanged += 1;
		return;
	}
	tally[row ? "refreshed" : "created"] += 1;
	if (!write) {
		return;
	}
	if (row) {
		await UpdateEntryModel.updateOne(
			{ _id: row._id },
			{ $set: change },
			{ runValidators: true, timestamps: false }
		);
	} else if ("title" in change) {
		const slug = await freeSlug(change.title, change.date);
		await UpdateEntryModel.create({ ...change, ...onlyNew, slug });
	}
}

/* ------------------------------ patch notes ------------------------------ */

/**
 * The activity post of each patch note. The old import left the posts with the
 * old id of their note and the notes without their post, so the likes and
 * comments showed on neither page. A note with several posts gets the one with
 * the most likes and comments.
 */
async function patchPosts() {
	const posts = await PostModel.find({ deleted: 0, kind: "patch" })
		.select("commentCount kind likeCount payload refId")
		.sort({ _id: 1 })
		.lean();
	const weight = (post: (typeof posts)[number]) =>
		(post.likeCount ?? 0) + (post.commentCount ?? 0);
	const byNote = new Map<string, (typeof posts)[number]>();
	for (const post of posts) {
		const key = refKey(post);
		const known = key ? byNote.get(key) : undefined;
		if (key && (!known || weight(post) > weight(known))) {
			byNote.set(key, post);
		}
	}
	return { byId: new Map(posts.map((p) => [String(p._id), p])), byNote, posts };
}

type Patches = Awaited<ReturnType<typeof readPatches>>;
type FeedPost = Awaited<ReturnType<typeof patchPosts>>["posts"][number];

const readPatches = () =>
	PatchModel.find({}).sort({ publishedAt: 1, _id: 1 }).lean();

/** The row of a patch note. Its page stays /patches/<number> for now. */
function patchFields(
	patch: Patches[number],
	post: FeedPost | undefined,
	row: OldRow | undefined,
	now: Date
) {
	const id = String(patch._id);
	const live = isPublished(patch);
	const title = patchTitle(patch.number, patch.title?.trim());
	const path = `/patches/${encodeURIComponent(patch.number)}`;
	return {
		body: textBody(patch.content ?? ""),
		cover: cover(patch.banner, title),
		createdBy: patch.authorId ?? null,
		date: (live ? patch.publishedAt : patch.createdAt) ?? now,
		feedPostId: post?._id ?? null,
		hidden: !live,
		major: hypeMajor(title),
		movedAt: now,
		patchNumber: patch.number,
		ref: { id, kind: "patch" as const, path, title },
		source: { id, kind: "hype-patches" as const, url: path },
		summary: markdownSummary(patch.content, title),
		title,
		type: "patch" as const,
		viewCount: Math.max(patch.viewCount ?? 0, row?.viewCount ?? 0),
	};
}

/** What a run writes for a patch note; null: its row is up to date. */
function patchChange(
	patch: Patches[number],
	post: FeedPost | undefined,
	row: OldRow | undefined,
	now: Date
) {
	if (!(row && upToDate(row, patch.updatedAt))) {
		return patchFields(patch, post, row, now);
	}
	const viewCount = patch.viewCount ?? 0;
	return viewCount > (row.viewCount ?? 0) ? { viewCount } : null;
}

async function movePatches(write: boolean, now: Date, result: MoveResult) {
	const [patches, rows, { byId, byNote, posts }] = await Promise.all([
		readPatches(),
		rowsOf("hype-patches"),
		patchPosts(),
	]);
	const tally = counts(patches.length);
	result.patches = tally;
	const linked = new Set<string>();
	for (const patch of patches) {
		const id = String(patch._id);
		const post =
			byId.get(String(patch.feedPostId)) ??
			byNote.get(id) ??
			byNote.get(`legacy:${patch.legacyId}`);
		if (post) {
			linked.add(String(post._id));
			result.posts.likes += post.likeCount ?? 0;
			result.posts.comments += post.commentCount ?? 0;
		}
		const row = rows.get(id);
		rows.delete(id);
		const change = patchChange(patch, post, row, now);
		// biome-ignore lint/performance/noAwaitInLoops: a small one-off, one write at a time
		await store(change, row, tally, write, { createdAt: patch.createdAt });
	}
	await hideGone(rows, write, tally);
	result.posts.linked = linked.size;
	result.posts.unlinked = posts.length - linked.size;
}

/* ------------------------------ in-game news ----------------------------- */

type NewsItems = Awaited<ReturnType<typeof readNews>>;

const readNews = () =>
	ServerNewsModel.find({}).sort({ startsAt: 1, _id: 1 }).lean();

function newsFields(item: NewsItems[number], now: Date) {
	const body = item.body ?? "";
	const link = item.link?.trim() || null;
	const title = item.title.trim() || "Update";
	const over = item.startsAt <= now || Boolean(item.legacyId);
	return {
		body: textBody(plainToMarkdown(body)),
		createdBy: item.createdBy ?? null,
		date: item.startsAt,
		game: {
			endsAt: item.endsAt,
			startsAt: item.startsAt,
			// Never told by the move: only an item still to start is told later.
			toldAt: item.toldAt ?? (over ? now : null),
		},
		link,
		movedAt: now,
		source: {
			id: String(item._id),
			kind: "in-game" as const,
			url: link ?? "/updates",
		},
		summary: clip(body.replace(SPACES_RE, " ").trim() || title),
		title,
		type: "update" as const,
	};
}

async function moveGameNews(write: boolean, now: Date, result: MoveResult) {
	const [items, rows] = await Promise.all([readNews(), rowsOf("in-game")]);
	const tally = counts(items.length);
	result.gameNews = tally;
	for (const item of items) {
		const id = String(item._id);
		const row = rows.get(id);
		rows.delete(id);
		const change =
			row && upToDate(row, item.updatedAt) ? null : newsFields(item, now);
		// The old id stays: likes and the weapon balance roll back use it.
		// biome-ignore lint/performance/noAwaitInLoops: a small one-off, one write at a time
		await store(change, row, tally, write, {
			_id: item._id,
			createdAt: item.createdAt,
		});
	}
	await hideGone(rows, write, tally);
}

/** Old records that have no moved row yet. */
async function missingRows(): Promise<string[]> {
	const [patches, items, moved] = await Promise.all([
		PatchModel.find({}).select("_id").lean(),
		ServerNewsModel.find({}).select("_id").lean(),
		UpdateEntryModel.find({ movedAt: { $ne: null } })
			.select("source.id source.kind")
			.lean(),
	]);
	const have = new Set(moved.map((r) => `${r.source.kind}:${r.source.id}`));
	return [
		...patches.map((p) => `hype-patches:${String(p._id)}`),
		...items.map((n) => `in-game:${String(n._id)}`),
	].filter((key) => !have.has(key));
}

/** Move everything; without `write` it only counts what it would do. */
export async function moveToUpdates({
	now = new Date(),
	write = false,
}: {
	now?: Date;
	write?: boolean;
} = {}): Promise<MoveResult> {
	const result: MoveResult = {
		gameNews: counts(0),
		missing: [],
		patches: counts(0),
		posts: { comments: 0, likes: 0, linked: 0, unlinked: 0 },
	};
	await movePatches(write, now, result);
	await moveGameNews(write, now, result);
	result.missing = await missingRows();
	return result;
}

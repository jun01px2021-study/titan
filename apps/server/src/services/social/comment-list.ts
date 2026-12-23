// Reading the comments under a post, and one comment with what is around it
// (#1416): what it answers above, its replies below.
import type { ReplyRules } from "@hype/contracts/social";
import type { CommentFold } from "@hype/contracts/support";
import { DELETED, mongoose, PendingReplyModel, ReplyModel } from "@hype/db";
import { type GuildPostScope, guildPostAccess } from "../guilds/post-access";
import { withFolds } from "../support/reported-comments";
import { blockedIdsOf, notByBlocked } from "./block-checks";
import {
	type CommentLean,
	type FeedComment,
	type HeldReply,
	serializeComments,
	serializeHeld,
} from "./comment-serialize";
import { socialNotFound } from "./errors";
import { followeeIds } from "./follows";
import { isObjectIdString } from "./ids";
import { type FeedPost, serializePosts } from "./posts";
import { type ReplyScope, replyRulesOf } from "./reply-rules";
import type { Viewer } from "./viewer";
import { getVisibleThread } from "./visible-post";

const { ObjectId } = mongoose.Types;

/** What the list reads of the post, or of the row of a page (#1636). */
type ListedPost = GuildPostScope & ReplyScope;
type ListedComment = FeedComment & { fold?: CommentFold };

/** The most comments one answer lists. */
const LIST_MAX = 500;
/** The most rows of one conversation read to find what is above and below. */
const CONVERSATION_MAX = 5000;

/** Comments as the viewer sees them: those they reported come folded (#201). */
const listed = async (
	rows: CommentLean[],
	viewer: Viewer | null
): Promise<ListedComment[]> =>
	withFolds(
		"comment",
		await serializeComments(rows, viewer),
		viewer?.id ?? null
	);

/** Those by players the viewer blocked are left out (#216). */
const visibleComments = async (post: ListedPost, viewer: Viewer | null) =>
	listed(
		await ReplyModel.find({
			deleted: DELETED.visible,
			postId: post._id,
			...notByBlocked("authorId", await blockedIdsOf(viewer?.id)),
		})
			.sort("createdAt _id")
			.limit(LIST_MAX)
			.lean<CommentLean[]>(),
		viewer
	);

/** Held replies the viewer may see: all for the post's author, else their own. */
async function heldRepliesOf(post: ListedPost, viewer: Viewer | null) {
	if (!viewer) {
		return [];
	}
	const own = String(post.authorId) === viewer.id;
	const held = await PendingReplyModel.find({
		postId: post._id,
		...(own ? {} : { authorId: new ObjectId(viewer.id) }),
	})
		.sort("createdAt _id")
		.limit(200)
		.lean<HeldReply[]>();
	return serializeHeld(held, viewer);
}

/** What the viewer may do under a post, and which writers there they follow. */
async function pageRules(
	post: ListedPost,
	viewer: Viewer | null,
	comments: readonly FeedComment[]
): Promise<{ following: string[]; rules: ReplyRules }> {
	const [access, followed] = await Promise.all([
		guildPostAccess(post, viewer),
		viewer ? followeeIds(new ObjectId(viewer.id)) : [],
	]);
	const writers = new Set(comments.map((c) => c.author.id));
	return {
		/** Writers here the viewer follows: the Following filter (#790). */
		following: followed.map(String).filter((id) => writers.has(id)),
		rules: await replyRulesOf(
			post,
			viewer?.id ?? null,
			Boolean(viewer) && access === "write"
		),
	};
}

/** load_comments.php: visible comments, oldest first. */
export async function listComments(postId: string, viewer: Viewer | null) {
	return visibleComments(await getVisibleThread(postId, viewer), viewer);
}

/** The comments under a post the viewer may read, as its page lists them. */
export async function commentsPageOf(post: ListedPost, viewer: Viewer | null) {
	const [items, held] = await Promise.all([
		visibleComments(post, viewer),
		heldRepliesOf(post, viewer),
	]);
	return {
		...(await pageRules(post, viewer, items)),
		items: [...items, ...held],
	};
}

/**
 * GET /posts/:id/comments: the comments, then the replies held for approval
 * that the viewer may see, and what the viewer may do there (#788).
 */
export async function listCommentsPage(postId: string, viewer: Viewer | null) {
	return await commentsPageOf(await getVisibleThread(postId, viewer), viewer);
}

type Row = CommentLean & { deleted?: number };

/** One comment as its own page shows it (#1416). */
export interface ReplyThread {
	/** What it answers, from the top-level comment down. No `comment`: removed. */
	ancestors: { comment?: ListedComment; id: string }[];
	comment: ListedComment;
	following: string[];
	post: FeedPost;
	/** Every reply below it at any depth, oldest first, then the held ones. */
	replies: ListedComment[];
	rules: ReplyRules;
}

/** The comment a row answers; replies from before #1416 only keep the top one. */
const parentOf = (row: CommentLean): string | null => {
	const id = row.inReplyToId ?? row.replyToId;
	return id ? String(id) : null;
};

/** The ids of everything a row answers, the closest first. */
function idsAbove(row: CommentLean, byId: ReadonlyMap<string, Row>): string[] {
	const seen = new Set<string>();
	let id = parentOf(row);
	while (id && !seen.has(id)) {
		seen.add(id);
		const above = byId.get(id);
		id = above ? parentOf(above) : null;
	}
	return [...seen];
}

/** GET /comments/:id: the comment, its post, what it answers and its replies. */
export async function readReplyThread(
	commentId: string,
	viewer: Viewer | null
): Promise<ReplyThread> {
	const focus = isObjectIdString(commentId)
		? await ReplyModel.findOne({
				_id: commentId,
				deleted: DELETED.visible,
			}).lean<Row>()
		: null;
	if (!focus) {
		throw socialNotFound("Comment not found");
	}
	const post = await getVisibleThread(String(focus.postId), viewer);
	const blocked = new Set((await blockedIdsOf(viewer?.id)).map(String));
	if (blocked.has(String(focus.authorId))) {
		throw socialNotFound("Comment not found");
	}
	const topId = focus.replyToId ?? focus._id;
	// Removed rows too: they still hold the conversation together.
	const rows = await ReplyModel.find({
		$or: [{ _id: topId }, { replyToId: topId }],
		postId: focus.postId,
	})
		.sort("createdAt _id")
		.limit(CONVERSATION_MAX)
		.lean<Row[]>();
	const byId = new Map(rows.map((row) => [String(row._id), row]));
	const shown = (row: Row | undefined): row is Row =>
		row !== undefined &&
		row.deleted === DELETED.visible &&
		!blocked.has(String(row.authorId));
	const focusId = String(focus._id);
	const above = idsAbove(focus, byId).reverse();
	const below = rows
		.filter((row) => shown(row) && idsAbove(row, byId).includes(focusId))
		.slice(0, LIST_MAX);
	const [comments, held, [feedPost]] = await Promise.all([
		listed(
			[...above.map((id) => byId.get(id)).filter(shown), focus, ...below],
			viewer
		),
		heldRepliesOf(post, viewer),
		serializePosts([post], viewer),
	]);
	const seen = new Map(comments.map((c) => [c.id, c]));
	const comment = seen.get(focusId);
	if (!(comment && feedPost)) {
		throw socialNotFound("Comment not found");
	}
	const under = new Set([focusId, ...below.map((row) => String(row._id))]);
	const replies = comments.slice(comments.indexOf(comment) + 1);
	return {
		...(await pageRules(post, viewer, comments)),
		ancestors: above.map((id) => ({ comment: seen.get(id), id })),
		comment,
		post: feedPost,
		replies: [
			...replies,
			...held.filter((h) => h.inReplyTo && under.has(h.inReplyTo)),
		],
	};
}

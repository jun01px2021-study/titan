// How comments reach the client: author, marks, likes and rendered text.
// Held replies (#788) use the same shape, flagged awaitingApproval.
import {
	CommentLikeModel,
	mongoose,
	PostModel,
	WITH_GUILD_ONLY,
} from "@hype/db";
import { createdIsoOf } from "@hype/db/lib/created-at";
import { type AuthorSummary, loadAuthors, unknownAuthor } from "./authors";
import {
	contentText,
	loadContentRenderContext,
	renderContentHtml,
} from "./content-text";
import { isModerator, type Viewer } from "./viewer";

const { ObjectId } = mongoose.Types;
type ObjectIdT = mongoose.Types.ObjectId;

export interface FeedComment {
	author: AuthorSummary;
	/**
	 * (#788) Held for the post author's approval: only they and its writer
	 * see it, and its id is the held reply's.
	 */
	awaitingApproval?: boolean;
	/** Written by the author of the post it is under. */
	byPostAuthor: boolean;
	canDelete: boolean;
	/** The viewer wrote it and may change its text (#908). */
	canEdit: boolean;
	canReport: boolean;
	createdAt: string;
	/** Edited since it was posted: when, with a history to open (#908). */
	editedAt: string | null;
	html: string;
	id: string;
	likeCount: number;
	liked: boolean;
	/** The post's author liked this comment (never set on their own comments). */
	likedByPostAuthor: boolean;
	message: string;
	postId: string;
	/** A reply: the top-level comment it sits under; null for a top-level one. */
	replyTo: string | null;
}

export interface CommentLean {
	_id: ObjectIdT;
	authorId: ObjectIdT;
	createdAt: Date;
	editedAt?: Date | null;
	/** Imported from the legacy site (its text may still be raw). */
	legacyId?: unknown;
	legacyTextFixedAt?: Date | null;
	likeCount?: number;
	message?: string;
	postId: ObjectIdT;
	replyToId?: ObjectIdT | null;
}

/**
 * For each comment: who wrote the post it is under, and whether that author
 * liked the comment. Posts without a player as author (news) have neither.
 */
async function postAuthorMarks(comments: CommentLean[]) {
	const postIds = new Map(comments.map((c) => [String(c.postId), c.postId]));
	const posts = await PostModel.find(
		{ _id: { $in: [...postIds.values()] } },
		"authorId",
		WITH_GUILD_ONLY
	).lean();
	const authorOf = new Map<string, string>();
	for (const post of posts) {
		if (post.authorId) {
			authorOf.set(String(post._id), String(post.authorId));
		}
	}
	const likes =
		authorOf.size > 0
			? await CommentLikeModel.find({
					commentId: { $in: comments.map((c) => c._id) },
					userId: {
						$in: [...new Set(authorOf.values())].map((id) => new ObjectId(id)),
					},
				})
					.select("commentId userId")
					.lean()
			: [];
	const liked = new Set(likes.map((l) => `${l.commentId}:${l.userId}`));
	return (c: CommentLean) => {
		const postAuthor = authorOf.get(String(c.postId));
		const byPostAuthor =
			postAuthor !== undefined && postAuthor === String(c.authorId);
		return {
			byPostAuthor,
			likedByPostAuthor:
				postAuthor !== undefined &&
				!byPostAuthor &&
				liked.has(`${c._id}:${postAuthor}`),
		};
	};
}

export async function serializeComments(
	comments: CommentLean[],
	viewer: Viewer | null
): Promise<FeedComment[]> {
	if (comments.length === 0) {
		return [];
	}
	const viewerId = viewer ? new ObjectId(viewer.id) : null;
	const [authors, marks, liked, text] = await Promise.all([
		loadAuthors(comments.map((c) => c.authorId)),
		postAuthorMarks(comments),
		viewerId
			? CommentLikeModel.find({
					commentId: { $in: comments.map((c) => c._id) },
					userId: viewerId,
				})
					.select("commentId")
					.lean()
			: Promise.resolve([]),
		loadContentRenderContext(comments),
	]);
	const likedSet = new Set(liked.map((l) => String(l.commentId)));
	const moderator = isModerator(viewer);
	return comments.map((c) => {
		const authorId = String(c.authorId);
		const isOwner = Boolean(viewer && viewer.id === authorId);
		return {
			...marks(c),
			author: authors.get(authorId) ?? unknownAuthor(authorId),
			canDelete: isOwner || moderator,
			canEdit: isOwner,
			canReport: Boolean(viewer) && !isOwner,
			createdAt: createdIsoOf(c),
			editedAt: c.editedAt ? c.editedAt.toISOString() : null,
			html: renderContentHtml(c, text),
			id: String(c._id),
			likeCount: c.likeCount ?? 0,
			liked: likedSet.has(String(c._id)),
			message: contentText(c),
			postId: String(c.postId),
			replyTo: c.replyToId ? String(c.replyToId) : null,
		};
	});
}

/** A reply held for approval, as stored (PendingReplyModel, #788). */
export interface HeldReply {
	_id: ObjectIdT;
	authorId: ObjectIdT;
	authorSteamId?: string | null;
	createdAt: Date;
	message: string;
	postId: ObjectIdT;
	replyToId?: ObjectIdT | null;
}

/** Held replies drawn as comments: no likes or reports; the viewer may drop them. */
export async function serializeHeld(
	held: HeldReply[],
	viewer: Viewer | null
): Promise<FeedComment[]> {
	const rows = await serializeComments(
		held.map((h) => ({ ...h, likeCount: 0 })),
		viewer
	);
	return rows.map((c) => ({
		...c,
		awaitingApproval: true,
		canDelete: true,
		canEdit: false,
		canReport: false,
		liked: false,
		likedByPostAuthor: false,
	}));
}

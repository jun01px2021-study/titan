// Thread comments as the API returns them: author, rendered HTML, the
// viewer's like, and the thread author's marks (#529: their own comments get
// an Author badge, comments they liked an "author liked" mark).
import type { ForumComment as CommentDto } from "@hype/contracts/forum";
import { type ForumComment, ForumCommentLikeModel } from "@hype/db";
import {
	authorOf,
	type ForumAuthor,
	loadAuthors,
	loadPostCounts,
} from "./authors";
import { isLegacyComment, renderCommentHtml } from "./comment-html";
import { buildRenderContext, type RenderContext } from "./format";
import { type ObjectId, Types } from "./mongo";
import { isMod, type Viewer } from "./shared";

export type CommentDoc = ForumComment & { _id: ObjectId };

/** Ids of the comments among `ids` that `userId` liked. */
async function likedBy(
	ids: ObjectId[],
	userId: ObjectId | string | null
): Promise<Set<string>> {
	if (!userId) {
		return new Set();
	}
	const likes = await ForumCommentLikeModel.find({
		commentId: { $in: ids },
		userId: new Types.ObjectId(String(userId)),
	})
		.select({ commentId: 1 })
		.lean();
	return new Set(likes.map((l) => String(l.commentId)));
}

function toDto(
	c: CommentDoc,
	ctx: RenderContext,
	authors: Map<string, ForumAuthor>,
	posts: Map<string, number>,
	liked: Set<string>,
	marks: { authorId: string; liked: Set<string> },
	viewer: Viewer | null
): CommentDto {
	const byThreadAuthor = String(c.authorId) === marks.authorId;
	return {
		author: {
			...authorOf(authors, c.authorId),
			posts: posts.get(String(c.authorId)) ?? 0,
		},
		byThreadAuthor,
		canDelete: Boolean(
			viewer && (String(c.authorId) === viewer.id || isMod(viewer))
		),
		createdAt: new Date(c.createdAt).toISOString(),
		html: renderCommentHtml(c, ctx),
		id: String(c._id),
		inReplyTo:
			c.inReplyToId && String(c.inReplyToId) !== String(c.parentId)
				? String(c.inReplyToId)
				: null,
		legacyId: typeof c.legacyId === "number" ? c.legacyId : null,
		liked: liked.has(String(c._id)),
		likedByThreadAuthor: !byThreadAuthor && marks.liked.has(String(c._id)),
		likes: c.likeCount ?? 0,
		parentId: c.parentId ? String(c.parentId) : null,
		replies: [],
	};
}

/** `threadAuthorId`: the author of the thread these comments are on. */
export async function hydrate(
	docs: CommentDoc[],
	viewer: Viewer | null,
	threadAuthorId: ObjectId
): Promise<CommentDto[]> {
	if (docs.length === 0) {
		return [];
	}
	const ids = docs.map((d) => d._id);
	const authorIds = docs.map((d) => d.authorId);
	const [authors, posts, ctx, liked, authorLiked] = await Promise.all([
		loadAuthors(authorIds),
		loadPostCounts(authorIds),
		buildRenderContext(
			docs.map((d) => d.message),
			docs.filter(isLegacyComment).map((d) => d.message)
		),
		likedBy(ids, viewer?.id ?? null),
		likedBy(ids, threadAuthorId),
	]);
	const marks = { authorId: String(threadAuthorId), liked: authorLiked };
	return docs.map((d) => toDto(d, ctx, authors, posts, liked, marks, viewer));
}

// What a reply answers (#1416): any comment or reply on the same post.
import { DELETED, type mongoose, ReplyModel } from "@hype/db";
import type { CommentLean } from "./comment-serialize";

type ObjectIdT = mongoose.Types.ObjectId;

export interface ReplyTarget {
	/** The writer of the comment it answers. */
	authorId: ObjectIdT;
	/** The comment or reply it answers, at any depth. */
	inReplyToId: ObjectIdT;
	/** The top-level comment the conversation is under. */
	replyToId: ObjectIdT;
}

/**
 * The visible comment on the post that a reply answers: the first of `ids`
 * that is still there, or null.
 */
export async function findReplyTarget(
	postId: ObjectIdT,
	ids: readonly ObjectIdT[]
): Promise<ReplyTarget | null> {
	if (ids.length === 0) {
		return null;
	}
	const rows = await ReplyModel.find({
		_id: { $in: [...ids] },
		deleted: DELETED.visible,
		postId,
	})
		.select("authorId replyToId")
		.lean<Pick<CommentLean, "_id" | "authorId" | "replyToId">[]>();
	for (const id of ids) {
		const row = rows.find((r) => r._id.equals(id));
		if (row) {
			return {
				authorId: row.authorId,
				inReplyToId: row._id,
				replyToId: row.replyToId ?? row._id,
			};
		}
	}
	return null;
}

/** The two ids a reply row keeps of what it answers. */
export const placeOf = (target: ReplyTarget | null) =>
	target
		? { inReplyToId: target.inReplyToId, replyToId: target.replyToId }
		: {};

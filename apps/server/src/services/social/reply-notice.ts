// Tells a player that someone answered their comment (#1416).
import type { mongoose } from "@hype/db";
import { inAudience } from "../guilds/post-access";
import { blockersAmong } from "./block-checks";
import { commentHref, notify, snippet } from "./notify";
import type { ReplyTarget } from "./reply-target";
import type { Viewer } from "./viewer";

type ObjectIdT = mongoose.Types.ObjectId;

/**
 * "New Reply" to the writer of the comment a reply answers: never to
 * themselves, not when the reply mentions them (they get the mention), and
 * only when they may read the post. Returns who was told, so the post's
 * subscribers can leave them out.
 */
export async function notifyAnswered(reply: {
	/** The only players who may read the post; null: anyone may. */
	audience: readonly ObjectIdT[] | null;
	commentId: ObjectIdT;
	content: string;
	mentioned: readonly ObjectIdT[];
	/** The comment is on a page that is no post (#1636). */
	onPage: boolean;
	postId: string;
	target: ReplyTarget | null;
	writer: Viewer;
}): Promise<ObjectIdT[]> {
	const { target, writer } = reply;
	if (
		!target ||
		String(target.authorId) === writer.id ||
		reply.mentioned.some((id) => String(id) === String(target.authorId)) ||
		!inAudience(reply.audience, target.authorId) ||
		(await blockersAmong(writer.id, [target.authorId])).size > 0
	) {
		return [];
	}
	await notify([
		{
			message: `${writer.name} replied to you: "${snippet(reply.content)}"`,
			payload: {
				commentId: String(reply.commentId),
				href: commentHref(reply, reply.commentId),
				postId: reply.postId,
			},
			recipientId: target.authorId,
			senderId: writer.id,
			title: "New Reply",
			type: "social.comment",
		},
	]);
	return [target.authorId];
}

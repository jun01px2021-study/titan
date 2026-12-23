// Replies that wait for the post author's approval (#788, "Review and
// approve replies"). A held reply lives in its own collection until the
// author approves it (it becomes a normal comment, at the time it was
// written) or it is declined or withdrawn (it is deleted). Only the post's
// author and the reply's writer ever see it.
import { type mongoose, PendingReplyModel, UserModel } from "@hype/db";
import {
	type FeedComment,
	type HeldReply,
	serializeComments,
} from "./comment-serialize";
import { publishComment } from "./comments";
import { socialForbidden, socialNotFound } from "./errors";
import { isObjectIdString } from "./ids";
import { notify, snippet } from "./notify";
import { getVisiblePost } from "./posts";
import { findReplyTarget } from "./reply-target";
import type { Viewer } from "./viewer";

type ObjectIdT = mongoose.Types.ObjectId;

const findHeld = async (heldId: string): Promise<HeldReply> => {
	const held = isObjectIdString(heldId)
		? await PendingReplyModel.findById(heldId).lean<HeldReply>()
		: null;
	if (!held) {
		throw socialNotFound("This reply was already handled");
	}
	return held;
};

/** The post's author lets a held reply in: it shows as a normal comment. */
export async function approveReply(
	viewer: Viewer,
	heldId: string
): Promise<FeedComment> {
	const held = await findHeld(heldId);
	const post = await getVisiblePost(String(held.postId), viewer);
	if (String(post.authorId) !== viewer.id) {
		throw socialForbidden("Only the author of the post can approve replies");
	}
	// One approval wins: a second press finds the row gone.
	const claimed = await PendingReplyModel.findOneAndDelete({
		_id: held._id,
	}).lean<HeldReply>();
	if (!claimed) {
		throw socialNotFound("This reply was already handled");
	}
	const writer = await UserModel.findById(claimed.authorId, "name").lean<{
		_id: ObjectIdT;
		name?: string;
	}>();
	// What it answered may be gone meanwhile: then it goes under the top-level
	// comment, and without that one it stands alone.
	const target = await findReplyTarget(
		post._id,
		[claimed.inReplyToId, claimed.replyToId].flatMap((id) => (id ? [id] : []))
	);
	const { comment } = await publishComment(
		{
			id: String(claimed.authorId),
			name: writer?.name ?? "A player",
			role: null,
			steamId: claimed.authorSteamId ?? "",
		},
		post,
		claimed.message,
		{ createdAt: claimed.createdAt, target }
	);
	await notify([
		{
			message: `${viewer.name} approved your reply: "${snippet(claimed.message)}"`,
			payload: {
				href: `/activity/${String(post._id)}#comment-${String(comment._id)}`,
				postId: String(post._id),
			},
			recipientId: claimed.authorId,
			senderId: post.authorId ?? undefined,
			title: "Reply approved",
			type: "social.comment",
		},
	]);
	const [serialized] = await serializeComments([comment], viewer);
	if (!serialized) {
		throw new Error("Comment serialisation failed");
	}
	return serialized;
}

/** The post's author declines a held reply, or its writer takes it back. */
export async function dropReply(viewer: Viewer, heldId: string): Promise<void> {
	const held = await findHeld(heldId);
	const post = await getVisiblePost(String(held.postId), viewer);
	const mayDrop =
		String(post.authorId) === viewer.id || String(held.authorId) === viewer.id;
	if (!mayDrop) {
		throw socialNotFound("This reply was already handled");
	}
	await PendingReplyModel.deleteOne({ _id: held._id });
}

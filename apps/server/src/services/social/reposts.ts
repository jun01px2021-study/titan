// Reposting a post and taking it back (#789). A repost is a row of the feed
// with a `repostOfId` and no text: one per player and post (./repost-id).
import type { RepostResult } from "@hype/contracts/social";
import { DELETED, mongoose, PostModel } from "@hype/db";

import { isDuplicateKey } from "./errors";
import type { PostLean } from "./post-fields";
import { recentlyNotified } from "./post-reactions";
import {
	notifyShare,
	REPOST_NOTICE,
	shareablePost,
	shareCounts,
} from "./post-shares";
import { repostIdOf } from "./repost-id";
import type { Viewer } from "./viewer";

const { ObjectId } = mongoose.Types;
type Reposter = Viewer & { steamId: string };

/**
 * Puts the player's repost in the feed, now. false: it was there already,
 * also when another request wrote it at the same moment.
 */
async function addRepost(
	viewer: Reposter,
	post: Pick<PostLean, "_id">
): Promise<boolean> {
	const now = new Date();
	try {
		const { modifiedCount, upsertedCount } = await PostModel.updateOne(
			{
				_id: repostIdOf(viewer.id, post._id),
				deleted: { $ne: DELETED.visible },
			},
			{
				$set: {
					authorId: new ObjectId(viewer.id),
					authorSteamId: viewer.steamId,
					createdAt: now,
					deleted: DELETED.visible,
					kind: "user",
					message: "",
					repostOfId: post._id,
					updatedAt: now,
				},
				$unset: { deletedAt: 1, deletedById: 1 },
			},
			{ upsert: true }
		);
		return modifiedCount + upsertedCount > 0;
	} catch (error) {
		// The row is there and visible, so the filter missed it and the insert
		// ran into its id.
		if (isDuplicateKey(error)) {
			return false;
		}
		throw error;
	}
}

/**
 * Takes the repost back. The row stays, hidden, so a feed that is open goes
 * on polling from it, and the next repost uses it again.
 */
async function removeRepost(viewer: Reposter, postId: string): Promise<void> {
	const now = new Date();
	await PostModel.updateOne(
		{ _id: repostIdOf(viewer.id, postId), deleted: DELETED.visible },
		{ $set: { deleted: DELETED.author, deletedAt: now, updatedAt: now } }
	);
}

/**
 * PUT /posts/:id/repost as an idempotent set. Taking a repost back always
 * works, also when the post is gone or its author limited it since.
 */
export async function setRepost(
	viewer: Reposter,
	asked: string,
	reposted: boolean
): Promise<RepostResult> {
	// An id is read in capitals too, but the repost's own id, the author's
	// notice and the count go by how it is written.
	const postId = asked.toLowerCase();
	if (reposted) {
		const post = await shareablePost(postId, viewer);
		const added = await addRepost(viewer, post);
		if (
			added &&
			post.authorId &&
			!(await recentlyNotified(
				post.authorId,
				new ObjectId(viewer.id),
				REPOST_NOTICE,
				postId
			))
		) {
			await notifyShare("repost", post, viewer, postId);
		}
	} else {
		await removeRepost(viewer, postId);
	}
	const counts = await shareCounts("repostOfId", [new ObjectId(postId)]);
	return { repostCount: counts.get(postId) ?? 0, reposted };
}

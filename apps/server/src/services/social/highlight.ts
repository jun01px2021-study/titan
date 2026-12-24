// Paid highlights (#345): a player pays gems so that their own post stands out
// in the feed for a while. Only its look changes, never its place. The gems
// and the highlight are one transaction, and the update only matches a post
// without a running highlight, so a double tap or a retry never pays twice.
//
// Staff (mod and up) can take a highlight away. No gems come back then, nor
// when the post is deleted, and the post can't be highlighted again: the
// player is told so before they pay.
import {
	POST_HIGHLIGHT_GEMS,
	POST_HIGHLIGHT_HOURS,
} from "@hype/contracts/social-limits";
import { DELETED, mongoose, PostModel, WITH_GUILD_ONLY } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";
import { debit } from "@hype/db/lib/wallet";

import { logStaffAction, type StaffActor } from "../admin/logs";
import { SocialError, socialForbidden, socialNotFound } from "./errors";
import { highlightEnd, isHighlightable } from "./highlight-rules";
import { isObjectIdString } from "./ids";
import { POST_FIELDS, type PostLean } from "./post-fields";
import { authorLabel } from "./removal";
import type { Viewer } from "./viewer";
import { getVisiblePost } from "./visible-post";

const { ObjectId } = mongoose.Types;

const HOUR_MS = 3_600_000;

const postGone = () => socialNotFound("Post not found");

/** Why the update matched nothing, from the row as it is now. */
function whyNot(post: PostLean | null) {
	if (!post) {
		return postGone();
	}
	return post.highlightRemovedAt
		? new SocialError(
				409,
				"HIGHLIGHT_REMOVED",
				"Staff removed this post's highlight, so it can't be highlighted again."
			)
		: new SocialError(
				409,
				"HIGHLIGHT_RUNNING",
				"This post is already highlighted."
			);
}

/**
 * POST /api/social/posts/:id/highlight { gems }: the author pays for the
 * price they were shown, or nothing happens.
 */
export async function highlightPost(
	viewer: Viewer,
	postId: string,
	gems: number,
	now = new Date()
): Promise<{ highlightedUntil: string }> {
	const post = await getVisiblePost(postId, viewer, "write");
	if (String(post.authorId) !== viewer.id || post.kind !== "user") {
		throw socialForbidden("You can only highlight your own posts.");
	}
	if (!isHighlightable(post)) {
		throw socialForbidden("A guestbook post can't be highlighted.");
	}
	if (gems !== POST_HIGHLIGHT_GEMS) {
		throw new SocialError(
			409,
			"PRICE_CHANGED",
			"The price has changed. Reload the page and try again."
		);
	}
	const until = new Date(now.getTime() + POST_HIGHLIGHT_HOURS * HOUR_MS);
	await withTransaction(async (session) => {
		const res = await PostModel.updateOne(
			{
				$or: [
					{ highlightedUntil: { $exists: false } },
					{ highlightedUntil: { $lte: now } },
				],
				_id: post._id,
				authorId: new ObjectId(viewer.id),
				deleted: DELETED.visible,
				highlightRemovedAt: { $exists: false },
			},
			{ $set: { highlightedUntil: until } },
			{ session }
		);
		if (res.modifiedCount !== 1) {
			throw whyNot(
				await PostModel.findOne(
					{ _id: post._id, deleted: DELETED.visible },
					POST_FIELDS,
					{ session, ...WITH_GUILD_ONLY }
				).lean<PostLean>()
			);
		}
		await debit(viewer.id, "gems", POST_HIGHLIGHT_GEMS, {
			reason: "social.highlight",
			ref: { id: post._id, type: "Post" },
			session,
		});
	});
	return { highlightedUntil: until.toISOString() };
}

/**
 * DELETE /api/social/staff/posts/:id/highlight. A post without a running
 * highlight stays as it is.
 */
export async function removeHighlight(
	actor: StaffActor,
	postId: string,
	now = new Date()
): Promise<{ highlighted: false }> {
	const post = isObjectIdString(postId)
		? await PostModel.findOne(
				{ _id: postId, deleted: DELETED.visible },
				`${POST_FIELDS} authorSteamId`,
				WITH_GUILD_ONLY
			).lean<PostLean & { authorSteamId?: string | null }>()
		: null;
	if (!post) {
		throw postGone();
	}
	if (highlightEnd(post, now)) {
		await withTransaction(async (session) => {
			const res = await PostModel.updateOne(
				{ _id: post._id, highlightedUntil: { $gt: now } },
				{
					$set: {
						highlightRemovedAt: now,
						highlightRemovedById: new ObjectId(String(actor.id)),
					},
					$unset: { highlightedUntil: 1 },
				},
				{ session }
			);
			if (res.modifiedCount === 1) {
				const by = authorLabel(post.authorSteamId, post.authorId);
				await logStaffAction(
					actor,
					`removed the highlight of feed post ${String(post._id)} by ${by}`,
					{ session }
				);
			}
		});
	}
	return { highlighted: false };
}

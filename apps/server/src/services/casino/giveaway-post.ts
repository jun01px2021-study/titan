// A giveaway's comments (#467) are the feed's: the activity bridge mirrors
// every "casino.giveaway.created" activity into a system post, and the
// giveaway page shows that post's comment thread, with its replies, likes,
// pictures and moderation. No second comment store.

import { ActivityModel, DELETED, PostModel } from "@hype/db";

import {
	ACTIVITY_REF_TYPE,
	type ActivityLean,
	mirrorBatch,
} from "../social/activity-bridge";
import { cached } from "../stats/cache";
import { ACTIVITY_TYPES } from "./common";

const POST_TTL_MS = 5 * 60_000;
/** The activity is written with the giveaway: look this far around it. */
const AROUND_MS = 86_400_000;

const mirroredPost = (activityId: string) =>
	PostModel.findOne({ refId: activityId, refType: ACTIVITY_REF_TYPE })
		.select("deleted")
		.lean();

async function findPostId(id: string, startedAt: Date): Promise<string | null> {
	const activity = await ActivityModel.findOne({
		createdAt: {
			$gte: new Date(startedAt.getTime() - AROUND_MS),
			$lte: new Date(startedAt.getTime() + AROUND_MS),
		},
		refId: id,
		type: ACTIVITY_TYPES.giveawayCreated,
		visibility: "public",
	})
		.select("actorId createdAt payload refId type")
		.lean<ActivityLean>();
	if (!activity) {
		return null;
	}
	const activityId = String(activity._id);
	let post = await mirroredPost(activityId);
	if (!post) {
		// Opened before the bridge's next run: mirror it now (idempotent).
		await mirrorBatch([activity]);
		post = await mirroredPost(activityId);
	}
	return post && (post.deleted ?? 0) === DELETED.visible
		? String(post._id)
		: null;
}

/**
 * The feed post that carries a giveaway's comments, or null when it has
 * none (no public activity, or the post was removed).
 */
export function giveawayPostId(
	id: string,
	startedAt: Date
): Promise<string | null> {
	return cached(`casino:giveaway-post:${id}`, POST_TTL_MS, () =>
		findPostId(id, startedAt)
	);
}

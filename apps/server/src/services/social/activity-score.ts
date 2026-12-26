// Legacy profile Activity Score: weighted counts of feed and forum activity.
// Posts the feed writes about a player's moments (#755) are not their activity.
import { MOMENT_KINDS } from "@hype/contracts/feed-settings";
import {
	DELETED,
	type mongoose,
	PostLikeModel,
	PostModel,
	PostSubscriptionModel,
	ReplyModel,
} from "@hype/db";

import { forumActivityCounts } from "./profile-extras";

type ObjectIdT = mongoose.Types.ObjectId;

/** Legacy Activity Score weights. */
export const ACTIVITY_WEIGHTS = {
	commentLiked: 1,
	commentLikes: 2.5,
	comments: 1,
	forumCommentLiked: 2,
	forumCommentLikes: 0.1,
	forumComments: 1,
	forumThreadReactions: 0.2,
	postLiked: 2,
	postLikes: 5,
	posts: 10,
	subscribed: 0.2,
	threads: 20,
	threadsReacted: 0.4,
	threadsSubscribed: 2,
} as const;
export type ActivityCounts = Record<keyof typeof ACTIVITY_WEIGHTS, number>;

export const activityScore = (counts: ActivityCounts): number =>
	Math.round(
		(Object.keys(ACTIVITY_WEIGHTS) as (keyof ActivityCounts)[]).reduce(
			(sum, key) => sum + counts[key] * ACTIVITY_WEIGHTS[key],
			0
		)
	);

/** A player's own posts, or replies: how many, and the likes on them. */
interface Written {
	likes: number;
	n: number;
}

export async function activityCounts(
	userId: ObjectIdT
): Promise<ActivityCounts> {
	const written = {
		authorId: userId,
		deleted: DELETED.visible,
		kind: { $nin: [...MOMENT_KINDS] },
	};
	const visible = (ids: ObjectIdT[]) => ({
		_id: { $in: ids },
		deleted: DELETED.visible,
	});
	const subscribedCount = async () => {
		const ids = await PostSubscriptionModel.find({ userId }).distinct("postId");
		return ids.length > 0 ? await PostModel.countDocuments(visible(ids)) : 0;
	};
	/** How many there are and the likes they got, in one read (#1459). */
	const countAndLikes = {
		$group: { _id: null, likes: { $sum: "$likeCount" }, n: { $sum: 1 } },
	};
	// Posts and replies both (#1416).
	const likedCounts = async () => {
		const ids = await PostLikeModel.find({ userId }).distinct("postId");
		if (ids.length === 0) {
			return [0, 0] as const;
		}
		return await Promise.all([
			PostModel.countDocuments(visible(ids)),
			ReplyModel.countDocuments(visible(ids)),
		]);
	};
	// All at once: no count waits for one it does not need (#1459).
	const [[posts], [comments], subscribed, [postLiked, commentLiked], forum] =
		await Promise.all([
			PostModel.aggregate<Written>([{ $match: written }, countAndLikes]),
			ReplyModel.aggregate<Written>([
				{ $match: { authorId: userId, deleted: DELETED.visible } },
				countAndLikes,
			]),
			subscribedCount(),
			likedCounts(),
			forumActivityCounts(userId),
		]);
	return {
		...forum,
		commentLiked,
		commentLikes: comments?.likes ?? 0,
		comments: comments?.n ?? 0,
		postLiked,
		postLikes: posts?.likes ?? 0,
		posts: posts?.n ?? 0,
		subscribed,
	};
}

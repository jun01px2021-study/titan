// The numbers behind the Activity Score. How many posts and replies there are
// and the likes on them come from one read each, and the forum counts from the
// ids that are read anyway (#1459): what counts must stay what it was.
//   cd apps/server && bun test src/services/social/activity-score.test.ts
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import {
	ForumCommentLikeModel,
	ForumCommentModel,
	ForumReactionModel,
	ForumSubscriptionModel,
	ForumThreadModel,
	mongoose,
	PostLikeModel,
	PostModel,
	PostSubscriptionModel,
	ReplyModel,
} from "@hype/db";

import { testDatabaseUrl } from "../../testing/db";
import { profileOps } from "../../testing/profiler";
import {
	ACTIVITY_WEIGHTS,
	type ActivityCounts,
	activityCounts,
} from "./activity-score";

/** The collections of posts, replies and the forum, in a database log. */
const COMMUNITY_READ = /\.(?:forum|social)_/;

const id = () => new mongoose.Types.ObjectId();
const player = id();
const other = id();

const NONE = Object.fromEntries(
	Object.keys(ACTIVITY_WEIGHTS).map((key) => [key, 0])
) as ActivityCounts;

/** Rows as they are stored; what a model asks for on creation is not needed. */
const insert = (
	model: { collection: { collectionName: string } },
	rows: mongoose.mongo.Document[]
) =>
	mongoose.connection
		.collection(model.collection.collectionName)
		.insertMany(rows);

beforeAll(async () => {
	await mongoose.connect(testDatabaseUrl("activity_score"));
	await mongoose.connection.dropDatabase();
	const post = id();
	const removed = id();
	const theirs = id();
	const thread = id();
	const theirThread = id();
	const comment = id();
	const theirComment = id();
	await insert(PostModel, [
		{ _id: post, authorId: player, deleted: 0, kind: "user", likeCount: 3 },
		// Legacy rows may lack the counter.
		{ authorId: player, deleted: 0, kind: "user" },
		{ _id: removed, authorId: player, deleted: 1, kind: "user", likeCount: 9 },
		// The feed wrote this one.
		{ authorId: player, deleted: 0, kind: "level_up", likeCount: 7 },
		// Only the guild's members may read it.
		{
			authorId: player,
			deleted: 0,
			guildOnly: true,
			kind: "user",
			likeCount: 5,
		},
		{ _id: theirs, authorId: other, deleted: 0, kind: "user", likeCount: 1 },
	]);
	await insert(ReplyModel, [
		{
			authorId: player,
			deleted: 0,
			kind: "user",
			likeCount: 2,
			postId: theirs,
		},
		{
			authorId: player,
			deleted: 2,
			kind: "user",
			likeCount: 4,
			postId: theirs,
		},
	]);
	await insert(PostLikeModel, [
		{ postId: theirs, userId: player },
		{ postId: removed, userId: player },
	]);
	await insert(PostSubscriptionModel, [{ postId: theirs, userId: player }]);
	await insert(ForumThreadModel, [
		{ _id: thread, authorId: player, deleted: 0 },
		{ authorId: player, deleted: 1 },
		{ _id: theirThread, authorId: other, deleted: 0 },
	]);
	await insert(ForumCommentModel, [
		{ _id: comment, authorId: player, deleted: 0, threadId: thread },
		{ authorId: player, deleted: 0, threadId: theirThread },
		{ _id: theirComment, authorId: other, deleted: 0, threadId: thread },
	]);
	await insert(ForumReactionModel, [
		{ emoteId: id(), threadId: thread, userId: other },
		// A reaction to their own thread is not one they got.
		{ emoteId: id(), threadId: thread, userId: player },
	]);
	await insert(ForumCommentLikeModel, [
		{ commentId: comment, userId: other },
		{ commentId: theirComment, userId: player },
	]);
	await insert(ForumSubscriptionModel, [
		{ threadId: theirThread, userId: player },
	]);
});

afterAll(async () => {
	await mongoose.connection.dropDatabase();
	await mongoose.disconnect();
});

describe("activity counts", () => {
	test("what a player wrote, liked and got", async () => {
		expect(await activityCounts(player)).toEqual({
			commentLiked: 0,
			commentLikes: 2,
			comments: 1,
			forumCommentLiked: 1,
			forumCommentLikes: 1,
			forumComments: 2,
			forumThreadReactions: 1,
			postLiked: 1,
			postLikes: 3,
			posts: 2,
			subscribed: 1,
			threads: 1,
			threadsReacted: 1,
			threadsSubscribed: 1,
		});
	});

	test("a player who did nothing: all 0, and no question about no ids", async () => {
		const { ops, result } = await profileOps(() => activityCounts(id()));
		expect(result).toEqual(NONE);
		// Two for the posts and replies, two lists of ids, five of the forum.
		const reads = ops.filter((op) => COMMUNITY_READ.test(String(op.ns)));
		expect(reads.length).toBeLessThanOrEqual(9);
	});
});

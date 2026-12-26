// bun test apps/server/src/services/stats/sources.test.ts
// Likes, reactions and subscriptions counted against the posts and comments
// they are on (#1459): the parents are read on their own, not joined to every
// row, and the counts stay what the join gave.
import { describe, expect, spyOn, test } from "bun:test";
import {
	ForumReactionModel,
	ForumThreadModel,
	PostLikeModel,
	PostModel,
	PostSubscriptionModel,
} from "@hype/db";

import {
	activityLeaderboard,
	COMMENT_LIKES,
	POST_LIKES,
	POST_SUBSCRIPTIONS,
	THREAD_REACTIONS,
} from "./activity-leaderboard";
import {
	countLinkedGiven,
	countLinkedReceived,
	countLinkedTotal,
} from "./sources";
import {
	makeProfile,
	ObjectId,
	seed,
	setupStatsDatabase,
} from "./stats.fixtures";

setupStatsDatabase();

const author = new ObjectId();
const fan = new ObjectId();
const other = new ObjectId();
const id = {
	deletedPost: new ObjectId(),
	deletedReply: new ObjectId(),
	guildPost: new ObjectId(),
	legacyPost: new ObjectId(),
	missing: new ObjectId(),
	post: new ObjectId(),
	reply: new ObjectId(),
};

async function seedPosts() {
	await seed(PostModel, [
		{ _id: id.post, authorId: author, deleted: 0 },
		{ _id: id.legacyPost, authorId: author }, // legacy row without `deleted`
		{ _id: id.guildPost, authorId: author, deleted: 0, guildOnly: true },
		{ _id: id.deletedPost, authorId: author, deleted: 2 },
		{ _id: id.reply, authorId: author, deleted: 0, postId: id.post },
		{ _id: id.deletedReply, authorId: author, deleted: 1, postId: id.post },
	]);
	await seed(PostLikeModel, [
		...Object.values(id).map((postId) => ({ postId, userId: fan })),
		{ postId: id.post, userId: author }, // self-like: given, not received
		{ postId: id.reply, userId: author },
		{ postId: id.post, userId: other },
	]);
}

const entries = (counts: Map<string, number>) =>
	Object.fromEntries(counts.entries());

describe("linked counts", () => {
	test("given: only rows on visible parents, posts and replies apart", async () => {
		await seedPosts();
		// A like on a guild-only post is one its giver gave.
		expect(entries(await countLinkedGiven(POST_LIKES, [fan, author]))).toEqual({
			[String(author)]: 1,
			[String(fan)]: 3,
		});
		expect(
			entries(await countLinkedGiven(COMMENT_LIKES, [fan, author]))
		).toEqual({ [String(author)]: 1, [String(fan)]: 1 });
		expect(entries(await countLinkedGiven(POST_LIKES, []))).toEqual({});
		expect(
			entries(await countLinkedGiven(POST_LIKES, [new ObjectId()]))
		).toEqual({});
	});

	test("received: without the author's own, and none on a hidden post", async () => {
		await seedPosts();
		expect(entries(await countLinkedReceived(POST_LIKES, [author]))).toEqual({
			// post: fan and other; legacyPost: fan. The guild-only one is left out.
			[String(author)]: 3,
		});
		expect(entries(await countLinkedReceived(COMMENT_LIKES, [author]))).toEqual(
			{ [String(author)]: 1 }
		);
		expect(entries(await countLinkedReceived(POST_LIKES, [fan]))).toEqual({});
	});

	test("total: every row on a visible parent", async () => {
		await seedPosts();
		// post x3, legacyPost, guildPost.
		expect(await countLinkedTotal(POST_LIKES)).toBe(5);
		expect(await countLinkedTotal(COMMENT_LIKES)).toBe(2);
		expect(await countLinkedTotal(POST_SUBSCRIPTIONS)).toBe(0);
	});

	test("two reactions of one player to one thread count twice", async () => {
		const thread = new ObjectId();
		await seed(ForumThreadModel, [
			{ _id: thread, authorId: author, deleted: 0 },
		]);
		await seed(ForumReactionModel, [
			{ emoteId: new ObjectId(), threadId: thread, userId: fan },
			{ emoteId: new ObjectId(), threadId: thread, userId: fan },
		]);
		expect(entries(await countLinkedGiven(THREAD_REACTIONS, [fan]))).toEqual({
			[String(fan)]: 2,
		});
		expect(
			entries(await countLinkedReceived(THREAD_REACTIONS, [author]))
		).toEqual({ [String(author)]: 2 });
		expect(await countLinkedTotal(THREAD_REACTIONS)).toBe(2);
	});

	test("a board reads the likes given once, and joins nothing", async () => {
		const player = await makeProfile({ name: "poster" });
		await seed(PostModel, [{ authorId: player.userId, deleted: 0 }]);
		const likes = spyOn(PostLikeModel, "aggregate");
		const subscriptions = spyOn(PostSubscriptionModel, "aggregate");
		try {
			await activityLeaderboard(25);
			const pipelines = [...likes.mock.calls, ...subscriptions.mock.calls].map(
				([pipeline]) => JSON.stringify(pipeline)
			);
			expect(pipelines.some((text) => text.includes("$lookup"))).toBe(false);
			const given = likes.mock.calls.filter(([pipeline]) =>
				JSON.stringify(pipeline).includes('{"$match":{"userId"')
			);
			expect(given).toHaveLength(1);
		} finally {
			likes.mockRestore();
			subscriptions.mockRestore();
		}
	});
});

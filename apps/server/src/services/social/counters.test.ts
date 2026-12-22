// social-reindex: stale post and comment counters (as the legacy import left
// them) are rebuilt from the comment and like rows; a second run writes nothing.
import { beforeEach, describe, expect, test } from "bun:test";
import { PostModel, ReplyModel } from "@hype/db";

import { clearTestDatabase } from "../../testing/db";
import { setupTestDb } from "../commerce/test-helpers";
import { player } from "../farm/test-helpers";
import { addComment, deleteComment, setCommentLike } from "./comments";
import { reindexSocialCounters } from "./counters";
import { setPostLike } from "./post-reactions";
import { createPost } from "./posts";

setupTestDb("social-counters");
beforeEach(clearTestDatabase);

const viewer = async (name: string) => ({
	...(await player()),
	name,
	role: "user",
});

describe("social-reindex", () => {
	test("rebuilds stale comment and like counts, then finds nothing to fix", async () => {
		const author = await viewer("count-op");
		const fan = await viewer("count-fan");
		const { postId } = await createPost(author, "count me");
		const { postId: quiet } = await createPost(author, "nobody here");
		const { comment: top } = await addComment(fan, postId, "top");
		await addComment(author, postId, "reply", top.id);
		const { comment: gone } = await addComment(fan, postId, "oops");
		await deleteComment(fan, gone.id);
		await setPostLike(fan, postId, true);
		await setCommentLike(author, top.id, true);

		// What the import left behind: zero comments, made-up likes.
		await PostModel.updateMany({}, { $set: { commentCount: 0, likeCount: 7 } });
		await ReplyModel.updateMany(
			{},
			{ $set: { commentCount: 5, likeCount: 3 } }
		);

		const first = await reindexSocialCounters();
		expect(first.postsFixed).toBe(2);
		expect(first.commentsFixed).toBe(3);

		const post = await PostModel.findById(postId).lean();
		expect(post?.commentCount).toBe(2);
		expect(post?.likeCount).toBe(1);
		const empty = await PostModel.findById(quiet).lean();
		expect(empty?.commentCount).toBe(0);
		expect(empty?.likeCount).toBe(0);
		const answered = await ReplyModel.findById(top.id).lean();
		expect(answered?.commentCount).toBe(1);
		expect(answered?.likeCount).toBe(1);
		const removed = await ReplyModel.findById(gone.id).lean();
		expect(removed?.commentCount).toBe(0);
		expect(removed?.likeCount).toBe(0);

		expect(await reindexSocialCounters()).toEqual({
			commentsFixed: 0,
			postsFixed: 0,
		});
	});
});

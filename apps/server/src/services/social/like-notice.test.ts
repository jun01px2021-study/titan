// What a like notification says and opens (#1662): a piece of the liked post,
// also for likes stored before they carried one, and the exact comment.
import { beforeEach, describe, expect, test } from "bun:test";
import { mongoose, NotificationModel } from "@hype/db";

import { clearTestDatabase } from "../../testing/db";
import { setupTestDb } from "../commerce/test-helpers";
import { player } from "../farm/test-helpers";
import { addComment, setCommentLike } from "./comments";
import { likedPost, quoteLikedPosts } from "./like-quotes";
import { setPostLike } from "./post-reactions";
import { createPost } from "./posts";

setupTestDb("like-notice");
beforeEach(clearTestDatabase);

const viewer = async (name: string) => ({
	...(await player()),
	name,
	role: "user",
});

const told = (who: { userId: mongoose.Types.ObjectId }, type: string) =>
	NotificationModel.find({ recipientId: who.userId, type }).lean();

describe("like notifications", () => {
	test("a liked post is quoted, cut to a short piece", async () => {
		const author = await viewer("lk-author");
		const fan = await viewer("lk-fan");
		const { postId } = await createPost(author, "First try on the new map");
		await setPostLike(fan, postId, true);
		const [note] = await told(author, "social.like");
		expect(note?.message).toBe(
			'lk-fan liked your post: "First try on the new map"'
		);
		expect(note?.payload).toMatchObject({ href: `/activity/${postId}` });
		expect(likedPost({ message: "a".repeat(300) }).length).toBeLessThan(130);
		expect(likedPost({ message: " " })).toBe("liked your post.");
	});

	test("an older like gets its quote when it is read, for the author only", async () => {
		const author = await viewer("ol-author");
		const other = await viewer("ol-other");
		const { postId } = await createPost(author, "An old post");
		const row = (message: string, id = postId) => ({
			_id: new mongoose.Types.ObjectId(),
			message,
			payload: { postId: id },
			type: "social.like",
		});
		const old = row("Ana liked your post.");
		const quoted = row('Bo liked your post: "An old post"');
		const gone = row("Cy liked your post.", "f".repeat(24));
		const rows = [old, quoted, gone];
		expect([...(await quoteLikedPosts(rows, author.id))]).toEqual([
			[String(old._id), 'Ana liked your post: "An old post"'],
		]);
		expect((await quoteLikedPosts(rows, other.id)).size).toBe(0);
	});

	test("likes of a comment and comments on a post open the comment", async () => {
		const author = await viewer("cl-author");
		const writer = await viewer("cl-writer");
		const { postId } = await createPost(author, "thoughts?");
		const { comment } = await addComment(writer, postId, "nice");
		await setCommentLike(author, comment.id, true);
		const href = `/activity/${postId}#comment-${comment.id}`;
		const [replied] = await told(author, "social.comment");
		expect(replied?.payload).toMatchObject({ href });
		const [liked] = await told(writer, "social.comment_like");
		expect(liked?.payload).toMatchObject({ href });
	});
});

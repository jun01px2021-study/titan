// #1416: comments and their likes become replies in the posts. The copy keeps
// ids, dates, authors and likes, is safe to repeat, follows later edits,
// removals and likes, and never touches the old rows; the catch-up carries
// over the gap without undoing what players did after the switch.
import { beforeEach, describe, expect, test } from "bun:test";
import {
	mongoose,
	PostLikeModel,
	PostModel,
	WITH_GUILD_ONLY,
	WITH_REPLIES,
} from "@hype/db";

import { clearTestDatabase } from "../../testing/db";
import { setupTestDb } from "../commerce/test-helpers";
import { compareSides, moveComments } from "./comments-to-posts";

setupTestDb("comments-to-posts");
beforeEach(clearTestDatabase);

const id = () => new mongoose.Types.ObjectId();
const oldComments = () => mongoose.connection.collection("social_comments");
const oldLikes = () => mongoose.connection.collection("social_comment_likes");
const at = (minute: number) => new Date(Date.UTC(2026, 0, 1, 0, minute));
const NOTHING = {
	likesAdded: 0,
	likesRemoved: 0,
	repliesAdded: 0,
	repliesChanged: 0,
};
const copy = () => moveComments({ mode: "copy" }, true);
const replyRow = (_id: mongoose.Types.ObjectId) =>
	PostModel.findOne({ _id }, null, WITH_REPLIES).lean();

async function seed() {
	const [author, fan] = [id(), id()];
	const post = await PostModel.create({
		authorId: author,
		commentCount: 2,
		legacyId: 7,
		message: "post",
	});
	const top = {
		_id: id(),
		authorId: fan,
		authorSteamId: "76561198000000001",
		createdAt: at(1),
		deleted: 0,
		legacyId: 7,
		legacyTextFixedAt: at(9),
		likeCount: 1,
		message: "top",
		postId: post._id,
	};
	const answer = {
		_id: id(),
		authorId: author,
		createdAt: at(2),
		deleted: 0,
		likeCount: 0,
		message: "answer",
		postId: post._id,
		replyToId: top._id,
	};
	const gone = {
		_id: id(),
		authorId: fan,
		createdAt: at(3),
		deleted: 2,
		deletedAt: at(4),
		deletedReason: "spam",
		likeCount: 0,
		message: "gone",
		postId: post._id,
		replyToId: top._id,
	};
	await oldComments().insertMany([top, answer, gone]);
	await oldLikes().insertOne({
		commentId: top._id,
		createdAt: at(5),
		userId: author,
	});
	await PostLikeModel.create({
		createdAt: at(5),
		postId: post._id,
		userId: fan,
	});
	return { answer, author, fan, gone, post, top };
}

describe("copy", () => {
	test("a dry run writes nothing", async () => {
		await seed();
		expect(await moveComments({ mode: "copy" }, false)).toEqual({
			likesAdded: 1,
			likesRemoved: 0,
			repliesAdded: 3,
			repliesChanged: 0,
		});
		expect((await compareSides()).replies.rows).toBe(0);
	});

	test("keeps ids, authors, dates, removals and likes; a second run finds nothing", async () => {
		const { answer, author, fan, gone, post, top } = await seed();
		const before = await oldComments().find().sort({ _id: 1 }).toArray();
		expect(await copy()).toMatchObject({ likesAdded: 1, repliesAdded: 3 });
		expect(await copy()).toEqual(NOTHING);

		const { comments, replies } = await compareSides();
		expect(replies).toEqual(comments);
		expect(replies).toMatchObject({
			authors: 2,
			likesOnReplies: 1,
			removed: 1,
			rows: 3,
			visible: 2,
		});
		expect(await replyRow(top._id)).toMatchObject({
			authorId: fan,
			commentCount: 1,
			createdAt: at(1),
			legacyCommentId: 7,
			likeCount: 1,
			message: "top",
			postId: post._id,
		});
		expect((await replyRow(top._id))?.inReplyToId).toBeUndefined();
		expect(await replyRow(answer._id)).toMatchObject({
			inReplyToId: top._id,
			replyToId: top._id,
		});
		expect(await replyRow(gone._id)).toMatchObject({
			deleted: 2,
			deletedAt: at(4),
			deletedReason: "spam",
		});
		expect(
			await PostLikeModel.countDocuments({ postId: top._id, userId: author })
		).toBe(1);
		// The old rows and the post stay as they were.
		expect(await oldComments().find().sort({ _id: 1 }).toArray()).toEqual(
			before
		);
		expect(await oldLikes().countDocuments()).toBe(1);
		expect((await PostModel.findById(post._id).lean())?.legacyId).toBe(7);
		expect(await PostLikeModel.countDocuments({ postId: post._id })).toBe(1);
	});

	test("replies stay out of every read that does not ask for them", async () => {
		const { answer, post } = await seed();
		await copy();
		expect(await PostModel.countDocuments({})).toBe(1);
		expect(await PostModel.findById(answer._id).lean()).toBeNull();
		expect(await PostModel.distinct("_id")).toEqual([post._id]);
		expect(await PostModel.find({}, null, WITH_GUILD_ONLY).lean()).toHaveLength(
			1
		);
		expect(await PostModel.aggregate([{ $match: {} }])).toHaveLength(1);
		expect(
			await PostModel.aggregate([{ $match: {} }]).option(
				WITH_REPLIES as Record<string, unknown>
			)
		).toHaveLength(4);
	});

	test("a later run follows edits, removals, restores and likes", async () => {
		const { answer, author, fan, gone, top } = await seed();
		await copy();
		await oldComments().updateOne(
			{ _id: answer._id },
			{ $set: { editedAt: at(20), message: "edited" } }
		);
		await oldComments().updateOne(
			{ _id: gone._id },
			{ $set: { deleted: 0 }, $unset: { deletedAt: "", deletedReason: "" } }
		);
		await oldLikes().deleteOne({ commentId: top._id, userId: author });
		await oldLikes().insertOne({
			commentId: answer._id,
			createdAt: at(21),
			userId: fan,
		});
		expect(await copy()).toEqual({
			likesAdded: 1,
			likesRemoved: 1,
			repliesAdded: 0,
			// `top` too: it has one more visible reply.
			repliesChanged: 3,
		});
		expect((await replyRow(answer._id))?.message).toBe("edited");
		const restored = await replyRow(gone._id);
		expect(restored?.deleted).toBe(0);
		expect(restored?.deletedAt).toBeUndefined();
		expect((await replyRow(top._id))?.commentCount).toBe(2);
		expect(await copy()).toEqual(NOTHING);
	});
});

describe("catch-up after the switch", () => {
	const since = at(30);
	const catchUp = () => moveComments({ mode: "catch-up", since }, true);

	test("carries over the gap and keeps what players did on the new side", async () => {
		const { answer, author, fan, post, top } = await seed();
		await copy();
		// In the gap, still on the old side.
		const late = {
			_id: id(),
			authorId: fan,
			createdAt: at(31),
			deleted: 0,
			likeCount: 0,
			message: "late",
			postId: post._id,
		};
		await oldComments().insertOne(late);
		await oldLikes().insertOne({
			commentId: late._id,
			createdAt: at(32),
			userId: author,
		});
		await oldComments().updateOne(
			{ _id: answer._id },
			{ $set: { deleted: 1, deletedAt: at(31) } }
		);
		// After the switch, on the new side.
		await PostModel.updateOne(
			{ _id: top._id },
			{ $set: { editedAt: at(40), message: "new text" } }
		);
		await PostLikeModel.deleteOne({ postId: top._id, userId: author });
		await PostLikeModel.create({
			createdAt: at(41),
			postId: top._id,
			userId: fan,
		});

		expect(await catchUp()).toEqual({
			likesAdded: 1,
			likesRemoved: 0,
			repliesAdded: 1,
			repliesChanged: 1,
		});
		expect((await replyRow(top._id))?.message).toBe("new text");
		expect((await replyRow(answer._id))?.deleted).toBe(1);
		expect((await replyRow(late._id))?.message).toBe("late");
		const likers = await PostLikeModel.find({ postId: top._id }).lean();
		expect(likers.map((like) => String(like.userId))).toEqual([String(fan)]);
		expect(await catchUp()).toEqual(NOTHING);
	});

	test("a comment restored on the new side stays restored", async () => {
		const { gone } = await seed();
		await copy();
		await PostModel.updateOne(
			{ _id: gone._id },
			{ $set: { deleted: 0 }, $unset: { deletedAt: "", deletedReason: "" } }
		);
		expect(await catchUp()).toEqual(NOTHING);
		expect((await replyRow(gone._id))?.deleted).toBe(0);
	});
});

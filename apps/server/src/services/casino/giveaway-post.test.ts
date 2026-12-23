// Giveaway comments (#467): the giveaway's feed post carries them, there from
// the first look at the page, and its host hears of each one.
import { beforeEach, describe, expect, test } from "bun:test";
import {
	ActivityModel,
	DELETED,
	mongoose,
	NotificationModel,
	PostModel,
	PostSubscriptionModel,
} from "@hype/db";

import { clearTestDatabase } from "../../testing/db";
import { setupTestDb } from "../commerce/test-helpers";
import { player } from "../farm/test-helpers";
import { syncActivityPosts } from "../social/activity-bridge";
import { listComments } from "../social/comment-list";
import { addComment } from "../social/comments";
import { clearCache } from "../stats/cache";
import { ACTIVITY_TYPES, recordActivity } from "./common";
import { giveawayCommentCounts, giveawayPostId } from "./giveaway-post";

setupTestDb("giveaway-post");
beforeEach(async () => {
	await clearTestDatabase();
	clearCache();
});

const viewer = async (name: string) => ({
	...(await player()),
	name,
	role: "user",
});

/** What createGiveaway records; returns the giveaway's id. */
async function openGiveaway(host: { id: string }): Promise<string> {
	const id = new mongoose.Types.ObjectId();
	await recordActivity({
		actorId: host.id,
		payload: { number: 1, pot: 500, title: "Free hats" },
		refId: id,
		refType: "Giveaway",
		type: ACTIVITY_TYPES.giveawayCreated,
	});
	return String(id);
}

async function postOf(giveawayId: string): Promise<string> {
	const postId = await giveawayPostId(giveawayId, new Date());
	if (!postId) {
		throw new Error("the giveaway has no post");
	}
	return postId;
}

describe("giveaway comments", () => {
	test("the first look makes the post, once, with the feed's own run", async () => {
		const host = await viewer("gp-host");
		const id = await openGiveaway(host);
		const postId = await postOf(id);
		await syncActivityPosts();
		clearCache();
		expect(await postOf(id)).toBe(postId);
		expect(await PostModel.countDocuments({ kind: "giveaway" })).toBe(1);
		expect(await PostSubscriptionModel.countDocuments({ postId })).toBe(1);
	});

	test("a comment shows in the thread and its host is told", async () => {
		const host = await viewer("gc-host");
		const guest = await viewer("gc-guest");
		const postId = await postOf(await openGiveaway(host));
		await addComment(guest, postId, "Good luck **all**");
		const [comment] = await listComments(postId, null);
		expect(comment?.author.id).toBe(guest.id);
		expect(comment?.html).toContain("<strong>all</strong>");
		const notes = await NotificationModel.find({
			recipientId: host.userId,
			type: "social.comment",
		}).lean();
		expect(notes).toHaveLength(1);
		expect(notes[0]?.payload).toMatchObject({ postId });
	});

	test("the lists count the comments of each giveaway", async () => {
		const host = await viewer("gl-host");
		const talked = await openGiveaway(host);
		const quiet = await openGiveaway(host);
		const postId = await postOf(talked);
		await postOf(quiet);
		await addComment(host, postId, "Good luck");
		await addComment(host, postId, "Two days left");
		const startedAt = new Date();
		const counts = () =>
			giveawayCommentCounts([
				{ id: talked, startedAt },
				{ id: quiet, startedAt },
			]);
		expect(await counts()).toEqual(new Map([[talked, 2]]));
		await PostModel.updateOne(
			{ _id: postId },
			{ $set: { deleted: DELETED.admin } }
		);
		expect(await counts()).toEqual(new Map());
	});

	test("none for a private or missing activity, or a removed post", async () => {
		const host = await viewer("gn-host");
		const hidden = await openGiveaway(host);
		await ActivityModel.updateOne(
			{ refId: hidden },
			{ $set: { visibility: "private" } }
		);
		expect(await giveawayPostId(hidden, new Date())).toBeNull();
		const unknown = String(new mongoose.Types.ObjectId());
		expect(await giveawayPostId(unknown, new Date())).toBeNull();

		const id = await openGiveaway(host);
		await PostModel.updateOne(
			{ _id: await postOf(id) },
			{ $set: { deleted: DELETED.admin } }
		);
		clearCache();
		expect(await giveawayPostId(id, new Date())).toBeNull();
	});
});

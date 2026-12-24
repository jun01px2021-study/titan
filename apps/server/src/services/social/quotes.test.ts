// Quote posts (#789): who may quote, the card of the quoted post, the counts,
// what the author hears, and that a card never shows a post its reader could
// not open. Reposts are in reposts.test.ts.
import { beforeEach, describe, expect, test } from "bun:test";
import {
	BlockModel,
	DELETED,
	FollowModel,
	mongoose,
	NotificationModel,
	PostModel,
} from "@hype/db";

import { clearTestDatabase } from "../../testing/db";
import { setupTestDb } from "../commerce/test-helpers";
import { player } from "../farm/test-helpers";
import { postInsights } from "./post-insights";
import { createPost, serializePosts } from "./posts";

setupTestDb("quotes");
beforeEach(clearTestDatabase);

const { ObjectId } = mongoose.Types;
const SOCIAL = /^social\./;

const viewer = async (name: string) => ({
	...(await player()),
	name,
	role: "user",
});
type Player = Awaited<ReturnType<typeof viewer>>;

const quote = async (who: Player, quotedPostId: string, text: string) =>
	(await createPost(who, text, undefined, { quotedPostId })).postId;

const shown = async (postId: string, who: Player | null) => {
	const row = await PostModel.findById(postId).lean();
	const [post] = await serializePosts([row as never], who);
	return post;
};

const noticesTo = (who: Player) =>
	NotificationModel.find({
		recipientId: who.userId,
		type: SOCIAL,
	}).lean();

/** A post, and a quote of it by another player. */
async function quoted() {
	const author = await viewer("qt-op");
	const fan = await viewer("qt-fan");
	const { postId } = await createPost(author, "the first word");
	const quoteId = await quote(fan, postId, "the second word");
	return { author, fan, postId, quoteId };
}

describe("a quote", () => {
	test("is a post of its own, with the other one as a card", async () => {
		const { author, postId, quoteId } = await quoted();
		const post = await shown(quoteId, null);
		expect(post?.html).toContain("the second word");
		expect(post?.quote?.post).toMatchObject({
			author: { id: author.id },
			html: expect.stringContaining("the first word"),
			id: postId,
		});
		expect((await shown(postId, null))?.quote).toBeNull();
	});

	test("of a quote shows one card, not a card in a card", async () => {
		const { quoteId } = await quoted();
		const third = await viewer("qt-third");
		const outer = await shown(await quote(third, quoteId, "and a third"), null);
		expect(outer?.quote?.post?.id).toBe(quoteId);
		expect(outer?.quote?.post?.quote?.post ?? null).toBeNull();
	});

	test("is counted on the quoted post and in its insights", async () => {
		const { author, fan, postId, quoteId } = await quoted();
		await quote(author, postId, "me again");
		expect((await shown(postId, fan))?.quoteCount).toBe(2);
		const insights = await postInsights(postId, author, {
			audience: "all",
			range: "since",
		});
		// Others only: the author's own quote is no reach.
		expect(insights).toMatchObject({ quotes: 1, reposts: 0 });
		await PostModel.updateOne({ _id: quoteId }, { deleted: DELETED.author });
		expect((await shown(postId, fan))?.quoteCount).toBe(1);
	});

	test("tells the author once, also when the text mentions them", async () => {
		const author = await viewer("qn-op");
		const fan = await viewer("qn-fan");
		const { postId } = await createPost(author, "tell me");
		const quoteId = await quote(fan, postId, `well said @${author.steamId}`);
		const notices = await noticesTo(author);
		expect(notices).toHaveLength(1);
		expect(notices[0]).toMatchObject({
			message: "qn-fan quoted your post.",
			payload: { href: `/activity/${quoteId}` },
			type: "social.quote",
		});
		await quote(author, postId, "quoting myself");
		expect(await noticesTo(author)).toHaveLength(1);
	});

	test("the same words may go with two posts, not twice with one", async () => {
		const { fan, postId, quoteId } = await quoted();
		await quote(fan, quoteId, "this");
		await quote(fan, postId, "this");
		await expect(quote(fan, postId, "this")).rejects.toMatchObject({
			code: "DUPLICATE_POST",
		});
	});
});

describe("who may quote", () => {
	test("whom the author lets reply", async () => {
		const author = await viewer("qw-op");
		const friend = await viewer("qw-friend");
		const stranger = await viewer("qw-stranger");
		await FollowModel.create({
			followeeId: friend.userId,
			followerId: author.userId,
		});
		const { postId } = await createPost(author, "a few", undefined, {
			replyAudience: "following",
		});
		await expect(quote(stranger, postId, "hm")).rejects.toMatchObject({
			code: "SHARE_LIMITED",
			status: 403,
		});
		expect(await PostModel.countDocuments({ quotedPostId: postId })).toBe(0);
		await quote(friend, postId, "thanks");
		expect((await shown(postId, null))?.quoteCount).toBe(1);
	});

	test("nobody across a block, and nothing that is gone", async () => {
		const { author, fan, postId, quoteId } = await quoted();
		await BlockModel.create({
			blockedId: fan.userId,
			blockerId: author.userId,
		});
		await expect(quote(fan, postId, "again")).rejects.toMatchObject({
			code: "BLOCKED",
			status: 403,
		});
		await PostModel.updateOne({ _id: quoteId }, { deleted: DELETED.author });
		await expect(quote(fan, quoteId, "again")).rejects.toMatchObject({
			status: 404,
		});
	});
});

describe("a quoted post the reader could not open has no card", () => {
	test("removed", async () => {
		const { fan, postId, quoteId } = await quoted();
		await PostModel.updateOne({ _id: postId }, { deleted: DELETED.author });
		const post = await shown(quoteId, fan);
		expect(post?.quote).toEqual({ post: null });
		expect(post?.html).toContain("the second word");
		expect(JSON.stringify(post)).not.toContain("the first word");
	});

	test("kept to a guild since", async () => {
		const { fan, postId, quoteId } = await quoted();
		await PostModel.updateOne(
			{ _id: postId },
			{ guildId: new ObjectId(), guildOnly: true }
		);
		for (const who of [fan, null]) {
			// biome-ignore lint/performance/noAwaitInLoops: one reader after another
			const post = await shown(quoteId, who);
			expect(post?.quote).toEqual({ post: null });
			expect(JSON.stringify(post)).not.toContain("the first word");
		}
	});

	test("by a player the reader blocked, and only for that reader", async () => {
		const { author, postId, quoteId } = await quoted();
		const reader = await viewer("qp-reader");
		await BlockModel.create({
			blockedId: author.userId,
			blockerId: reader.userId,
		});
		expect((await shown(quoteId, reader))?.quote).toEqual({ post: null });
		expect((await shown(quoteId, null))?.quote?.post?.id).toBe(postId);
	});
});

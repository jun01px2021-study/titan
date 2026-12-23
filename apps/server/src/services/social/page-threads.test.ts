// Comments on pages that are no post (#1636): one hidden row per page, who may
// read and write there, closed pages, and who hears about a comment.
import { beforeEach, describe, expect, test } from "bun:test";
import {
	EventModel,
	mongoose,
	NotificationModel,
	PostModel,
	ReplyModel,
	Tf2ListingModel,
	Tf2TradePostModel,
	TradeBanModel,
	VoteModel,
	WITH_PAGE_THREADS,
} from "@hype/db";

import { clearTestDatabase } from "../../testing/db";
import { setupTestDb } from "../commerce/test-helpers";
import { player } from "../farm/test-helpers";
import { readReplyThread } from "./comment-list";
import { deleteComment, setCommentLike } from "./comments";
import { listFeed } from "./feed";
import { readCounts } from "./live-counts";
import { addPageComment, listPageComments } from "./page-comments";
import { editComment } from "./post-edit";
import { setPostLike } from "./post-reactions";
import { getVisiblePost } from "./visible-post";

setupTestDb("page-threads");
beforeEach(clearTestDatabase);

const oid = (id: string) => new mongoose.Types.ObjectId(id);
const viewer = async (name: string, role = "user") => ({
	...(await player()),
	name,
	role,
});

const event = async (host: { id: string }, more: object = {}) =>
	String(
		(
			await EventModel.create({
				endAt: new Date(Date.now() + 7_200_000),
				hostId: oid(host.id),
				startAt: new Date(Date.now() + 3_600_000),
				title: "Friday Cup",
				...more,
			})
		)._id
	);

const trade = async (owner: { id: string; steamId: string }) =>
	String(
		(
			await Tf2ListingModel.create({
				bumpedAt: new Date(),
				ownerId: oid(owner.id),
				ownerSteamId: owner.steamId,
				tradeOfferUrl: "https://steamcommunity.com/tradeoffer/new/",
			})
		)._id
	);

const threads = () =>
	PostModel.find({ kind: "page" }, null, WITH_PAGE_THREADS).lean();
const heard = async (who: { id: string }) =>
	(
		await NotificationModel.find({ recipientId: oid(who.id) })
			.sort("_id")
			.lean()
	).map((n) => ({
		href: (n.payload as { href?: string } | undefined)?.href,
		message: n.message,
	}));

describe("comments on a page", () => {
	test("comments, answers and likes work as under a post", async () => {
		const host = await viewer("Host");
		const ann = await viewer("Ann");
		const id = await event(host);
		expect(await listPageComments("event", id, null)).toMatchObject({
			items: [],
			rules: { canReply: false, closed: false },
		});
		expect(await threads()).toEqual([]);

		const { comment } = await addPageComment(ann, "event", id, "count me in");
		const { comment: answer } = await addPageComment(
			host,
			"event",
			id,
			"see you there",
			comment.id
		);
		await setCommentLike(host, comment.id, true);
		const { items } = await listPageComments("event", id, ann);
		expect(items).toMatchObject([
			{ commentCount: 1, id: comment.id, likeCount: 1, replyTo: null },
			{ byPostAuthor: true, id: answer.id, inReplyTo: comment.id },
		]);
		expect(items[0]?.likedByPostAuthor).toBe(true);

		const page = await readReplyThread(answer.id, null);
		expect(page.ancestors.map((a) => a.id)).toEqual([comment.id]);
		expect(page.post).toMatchObject({
			canDelete: false,
			kind: "page",
			page: { href: `/events/${id}`, title: "Friday Cup", type: "event" },
		});
		expect((await editComment(ann, comment.id, "I am in")).message).toBe(
			"I am in"
		);
		await deleteComment(host, answer.id);
		expect((await listPageComments("event", id, null)).items).toHaveLength(1);
		expect((await threads())[0]?.commentCount).toBe(1);
	});

	test("the page's row is one, and no post", async () => {
		const host = await viewer("Host");
		const ann = await viewer("Ann");
		const bob = await viewer("Bob");
		const id = await event(host);
		await Promise.all([
			addPageComment(ann, "event", id, "first"),
			addPageComment(bob, "event", id, "also first"),
		]);
		const [thread, ...rest] = await threads();
		expect(rest).toEqual([]);
		const threadId = String(thread?._id);
		expect(await ReplyModel.countDocuments({ postId: thread?._id })).toBe(2);

		expect(await PostModel.countDocuments({})).toBe(0);
		expect((await listFeed({ limit: 10, scope: "all" }, null)).items).toEqual(
			[]
		);
		await expect(getVisiblePost(threadId, host)).rejects.toMatchObject({
			status: 404,
		});
		await expect(setPostLike(ann, threadId, true)).rejects.toMatchObject({
			status: 404,
		});
		expect(await readCounts([threadId], null)).toEqual([
			{ commentCount: 2, id: threadId, likeCount: 0 },
		]);
	});

	test("the owner hears of a comment, a commenter of an answer alone", async () => {
		const host = await viewer("Host");
		const ann = await viewer("Ann");
		const bob = await viewer("Bob");
		const id = await event(host);
		const { comment } = await addPageComment(ann, "event", id, "hello");
		const { comment: other } = await addPageComment(bob, "event", id, "hi");
		expect(await heard(ann)).toEqual([]);
		expect(await heard(host)).toEqual([
			{
				href: `/activity/reply/${comment.id}#comment-${comment.id}`,
				message: 'Ann commented on Friday Cup: "hello"',
			},
			{
				href: `/activity/reply/${other.id}#comment-${other.id}`,
				message: 'Bob commented on Friday Cup: "hi"',
			},
		]);
		const { comment: answer } = await addPageComment(
			bob,
			"event",
			id,
			"welcome",
			comment.id
		);
		expect(await heard(ann)).toEqual([
			{
				href: `/activity/reply/${answer.id}#comment-${answer.id}`,
				message: 'Bob replied to you: "welcome"',
			},
		]);
	});
});

describe("who may read and write", () => {
	test("a pending event is there for its hosts and moderators only", async () => {
		const host = await viewer("Host");
		const ann = await viewer("Ann");
		const mod = await viewer("Mod", "mod");
		const id = await event(host, { pending: true });
		const { comment } = await addPageComment(host, "event", id, "draft");
		for (const who of [null, ann]) {
			// biome-ignore lint/performance/noAwaitInLoops: one reader at a time
			await expect(listPageComments("event", id, who)).rejects.toMatchObject({
				status: 404,
			});
			await expect(readReplyThread(comment.id, who)).rejects.toMatchObject({
				status: 404,
			});
		}
		await expect(
			addPageComment(ann, "event", id, "let me in")
		).rejects.toMatchObject({ status: 404 });
		await expect(setCommentLike(ann, comment.id, true)).rejects.toMatchObject({
			status: 404,
		});
		expect((await listPageComments("event", id, mod)).items).toHaveLength(1);
		expect(await readCounts([comment.id], ann)).toEqual([]);
	});

	test("an event from before co-hosts has comments like any other", async () => {
		const host = await viewer("Host");
		const ann = await viewer("Ann");
		const id = await event(host);
		await EventModel.collection.updateOne(
			{ _id: oid(id) },
			{ $unset: { coHostIds: "", deleted: "", pending: "" } }
		);
		expect(await listPageComments("event", id, ann)).toMatchObject({
			items: [],
			rules: { canReply: true, closed: false },
		});
		await addPageComment(ann, "event", id, "old but gold");
		expect((await listPageComments("event", id, null)).items).toMatchObject([
			{ message: "old but gold" },
		]);
	});

	test("a closed trade keeps its comments and takes no new ones", async () => {
		const owner = await viewer("Owner");
		const ann = await viewer("Ann");
		const id = await trade(owner);
		const { comment } = await addPageComment(ann, "trade", id, "nice hat");
		await Tf2TradePostModel.updateOne(
			{ _id: id },
			{ $set: { status: "closed" } }
		);
		await expect(
			addPageComment(ann, "trade", id, "still there?")
		).rejects.toMatchObject({ code: "COMMENTS_CLOSED", status: 409 });
		expect(await listPageComments("trade", id, ann)).toMatchObject({
			items: [{ id: comment.id }],
			rules: { canReply: false, closed: true },
		});
		expect((await setCommentLike(owner, comment.id, true)).likeCount).toBe(1);
	});

	test("a trade ban stops comments on trades, not elsewhere", async () => {
		const owner = await viewer("Owner");
		const ann = await viewer("Ann");
		const id = await trade(owner);
		const { comment } = await addPageComment(ann, "trade", id, "nice hat");
		await TradeBanModel.create({
			createdAt: new Date(),
			expiresAt: null,
			issuedById: oid(owner.id),
			reason: "Scamming",
			steamId: ann.steamId,
			userId: oid(ann.id),
		});
		const refused = { code: "TRADE_BANNED", status: 403 };
		await expect(
			addPageComment(ann, "trade", id, "one more")
		).rejects.toMatchObject(refused);
		await expect(
			editComment(ann, comment.id, "add me instead")
		).rejects.toMatchObject(refused);
		await addPageComment(ann, "event", await event(owner), "count me in");
	});

	test("a page that does not exist has no comments", async () => {
		const ann = await viewer("Ann");
		const gone = String(new mongoose.Types.ObjectId());
		for (const [type, id] of [
			["event", gone],
			["event", "nonsense"],
			["coinflip", "12"],
			["jackpot", "0x1"],
			["map", "no_such_map"],
		] as const) {
			// biome-ignore lint/performance/noAwaitInLoops: one page at a time
			await expect(listPageComments(type, id, ann)).rejects.toMatchObject({
				status: 404,
			});
		}
		expect(await threads()).toEqual([]);
	});

	test("two pages with the same id keep their comments apart", async () => {
		const ann = await viewer("Ann");
		const id = await event(ann);
		await VoteModel.create({
			_id: oid(id),
			title: "More maps?",
			userId: oid(ann.id),
		});
		await addPageComment(ann, "event", id, "on the event");
		await addPageComment(ann, "vote", id, "on the vote");
		expect((await listPageComments("vote", id, null)).items).toMatchObject([
			{ message: "on the vote" },
		]);
		expect(await threads()).toHaveLength(2);
	});
});

// Polls in forum threads in the bell (#262) against the local replica set
// (throwaway db): followers and category watchers hear of a thread once, and
// who voted hears the result.
// Run: cd apps/server && bun test src/services/vote-notices/forum-polls.test.ts
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import {
	createDb,
	FollowModel,
	ForumCategoryModel,
	ForumThreadModel,
	mongoose,
	NotificationModel,
	PollModel,
	PollOptionModel,
	PollVoteModel,
	ProfileModel,
	PushOnceModel,
	UserModel,
	VoteNoticeModel,
} from "@hype/db";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";
import { setCategoryWatch } from "../forum/category-watch";
import { setNotifyLevel } from "../forum/notify-level";
import { votePoll } from "../forum/polls";
import type { Viewer } from "../forum/shared";
import { createThread } from "../forum/threads";
import { runVoteNotices, SETTLE_MS } from "./run";

type Player = Viewer & { name: string; role: string; steamId: string };

const LENGTH_S = 3600;
const later = (ms: number) => new Date(Date.now() + ms);
const settled = () => later(SETTLE_MS + 1000);
const ended = () => later(LENGTH_S * 1000 + 1000);

let seq = 0;
let category = "";

async function makeUser(prefs: Record<string, boolean> = {}): Promise<Player> {
	seq += 1;
	const steamId = String(76_561_198_500_000_000n + BigInt(seq));
	const name = `poller${seq}`;
	const userId = new mongoose.Types.ObjectId();
	await UserModel.create({
		_id: userId,
		email: `${steamId}@steam.invalid`,
		name,
		role: "user",
		steamId,
	});
	await ProfileModel.create({
		lastSeenWebAt: new Date(),
		name,
		notificationPrefs: prefs,
		steamId,
		userId,
	});
	return { id: String(userId), name, role: "user", steamId };
}

const oid = (id: string) => new mongoose.Types.ObjectId(id);
const follow = (follower: Player, followee: Player) =>
	FollowModel.create({
		followeeId: oid(followee.id),
		followerId: oid(follower.id),
	});

const pollThread = async (author: Player, length = LENGTH_S) =>
	(
		await createThread(author, {
			message: "Tell me what you think",
			poll: { length, options: ["Scout", "Medic"], question: "Best class?" },
			tagIds: [category],
			title: "Class talk",
		})
	).id;

/** Votes for the first option of the thread's poll. */
async function voteFor(voter: Player, threadId: string): Promise<void> {
	const poll = await PollModel.findOne({ threadId: oid(threadId) }).lean();
	const option = await PollOptionModel.findOne({ pollId: poll?._id })
		.sort({ position: 1 })
		.lean();
	await votePoll(voter, threadId, String(option?._id));
}

const typesOf = async (player: Player, threadId: string) =>
	(
		await NotificationModel.find({
			"payload.threadId": threadId,
			recipientId: oid(player.id),
		})
			.sort({ _id: 1 })
			.lean()
	).map((row) => row.type);

beforeAll(async () => {
	await createDb({ DATABASE_URL: SERVER_TEST_DB_URL, NODE_ENV: "test" });
	await resetTestDatabase();
	await Promise.all([
		ForumThreadModel.createIndexes(),
		PollVoteModel.init(),
		PushOnceModel.init(),
		VoteNoticeModel.init(),
	]);
	category = String((await ForumCategoryModel.create({ name: "Talk" }))._id);
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

describe("polls in forum threads", () => {
	test("a follower or watcher hears of the thread exactly once", async () => {
		const author = await makeUser();
		const follower = await makeUser();
		const watcher = await makeUser();
		const both = await makeUser();
		const muted = await makeUser();
		const off = await makeUser({ newVotes: false });
		const stranger = await makeUser();
		await Promise.all([
			follow(follower, author),
			follow(both, author),
			follow(muted, author),
			follow(off, author),
			setCategoryWatch(watcher, category, true),
			setCategoryWatch(both, category, true),
		]);
		const threadId = await pollThread(author);
		await setNotifyLevel(muted, threadId, "muted");
		await runVoteNotices({ now: settled() });
		await runVoteNotices({ now: settled() });

		expect(await typesOf(follower, threadId)).toEqual(["forum.poll.new"]);
		expect(await typesOf(watcher, threadId)).toEqual(["forum.category.thread"]);
		expect(await typesOf(both, threadId)).toEqual(["forum.category.thread"]);
		for (const player of [author, muted, off, stranger]) {
			// biome-ignore lint/performance/noAwaitInLoops: a few reads
			expect(await typesOf(player, threadId)).toEqual([]);
		}
		const [toWatcher, toFollower] = await Promise.all(
			[watcher, follower].map((player) =>
				NotificationModel.findOne({ recipientId: oid(player.id) }).lean()
			)
		);
		expect(toWatcher?.title).toBe("New Poll");
		expect(toFollower).toMatchObject({
			category: "forum",
			message: `${author.name} posted a poll: "Best class?"`,
			push: false,
		});
	});

	test("who voted hears the result once, also the author", async () => {
		const author = await makeUser();
		const voter = await makeUser();
		const off = await makeUser({ voteResults: false });
		const threadId = await pollThread(author);
		await voteFor(voter, threadId);
		await voteFor(off, threadId);
		await voteFor(author, threadId);
		await runVoteNotices({ now: settled() });
		expect(await typesOf(voter, threadId)).toEqual([]);

		const now = ended();
		await Promise.all([runVoteNotices({ now }), runVoteNotices({ now })]);
		await runVoteNotices({ now });
		expect(await typesOf(voter, threadId)).toEqual(["forum.poll.result"]);
		expect(await typesOf(author, threadId)).toEqual(["forum.poll.result"]);
		expect(await typesOf(off, threadId)).toEqual([]);
		const row = await NotificationModel.findOne({
			recipientId: oid(voter.id),
		}).lean();
		expect(row?.message).toBe(
			'Scout won with 100% of the votes: "Best class?"'
		);
	});

	test("a deleted thread tells nothing, a poll without an end has no result", async () => {
		const author = await makeUser();
		const voter = await makeUser();
		const deleted = await pollThread(author);
		const endless = await pollThread(author, 0);
		await voteFor(voter, deleted);
		await voteFor(voter, endless);
		await runVoteNotices({ now: settled() });
		await ForumThreadModel.updateOne(
			{ _id: oid(deleted) },
			{ $set: { deleted: 1 } }
		);
		await runVoteNotices({ now: ended() });
		expect(await typesOf(voter, deleted)).toEqual([]);
		expect(await typesOf(voter, endless)).toEqual([]);
		expect(await VoteNoticeModel.countDocuments()).toBe(0);
	});
});

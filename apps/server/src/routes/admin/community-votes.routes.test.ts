// bun test apps/server/src/routes/admin/community-votes.routes.test.ts
// The staff queue of community votes (/admin/workshop-reviews/votes, #393):
// who may read it, what waits in it and in which order, the count beside the
// menu entry, and accepting or closing a vote taking it off the queue.
import { beforeEach, describe, expect, test } from "bun:test";
import type { CommunityVoteQueueResponse } from "@hype/contracts/community-votes";
import type { StaffQueues } from "@hype/contracts/staff-queues";
import {
	mongoose,
	VoteBetPoolModel,
	VoteModel,
	VoteOptionModel,
	VoteResultModel,
} from "@hype/db";

import { errorCode } from "../../testing/test-client";
import { loadParityAdminSuite } from "./parity-admin.fixtures";

const { call, makeUser, staff } = await loadParityAdminSuite();

const PATH = "/api/admin/community-votes";
const DAY = 86_400_000;

/** A vote asked `daysAgo` days ago, waiting for review unless `over` says so. */
async function seedVote(
	title: string,
	daysAgo: number,
	over: Record<string, unknown> = {}
) {
	const vote = await VoteModel.create({
		createdAt: new Date(Date.now() - daysAgo * DAY),
		title,
		userId: new mongoose.Types.ObjectId(),
		...over,
	});
	return String(vote._id);
}

async function list(query = ""): Promise<CommunityVoteQueueResponse> {
	const res = await call("GET", `${PATH}${query}`, { user: staff.mod });
	expect(res.status).toBe(200);
	return (await res.json()) as CommunityVoteQueueResponse;
}

const titles = async (query?: string) =>
	(await list(query)).items.map((vote) => vote.title);

async function waiting(): Promise<number> {
	const res = await call("GET", "/api/admin/queues", { user: staff.mod });
	return ((await res.json()) as StaffQueues).communityVotes;
}

beforeEach(async () => {
	await Promise.all([
		VoteBetPoolModel.deleteMany({}),
		VoteModel.deleteMany({}),
		VoteOptionModel.deleteMany({}),
		VoteResultModel.deleteMany({}),
	]);
});

describe("who may read it", () => {
	test("moderators; players get 403 and signed out is 401", async () => {
		const player = await makeUser("user");
		expect((await call("GET", PATH, { user: player })).status).toBe(403);
		expect((await call("GET", PATH)).status).toBe(401);
		expect(await titles()).toEqual([]);
	});
});

describe("what waits", () => {
	test("votes nobody reviewed, oldest first, and their count", async () => {
		await seedVote("Newest", 1);
		await seedVote("Oldest", 9);
		await seedVote("Ran out", 5, { endsAt: new Date(Date.now() - DAY) });
		await seedVote("Accepted", 8, { result: "accepted" });
		await seedVote("Closed by its author", 7, { result: "closed" });
		await seedVote("Closed by staff", 6, { result: "closed_mod" });
		await seedVote("Deleted", 4, { deleted: true });
		const { items } = await list();
		expect(items.map((v) => [v.title, v.expired])).toEqual([
			["Oldest", false],
			["Ran out", true],
			["Newest", false],
		]);
		expect(await waiting()).toBe(3);
	});

	test("a page at a time, each vote once", async () => {
		await seedVote("First", 3);
		await seedVote("Second", 2);
		await seedVote("Third", 1);
		const first = await list("?limit=2");
		expect(first.items.map((v) => v.title)).toEqual(["First", "Second"]);
		const cursor = encodeURIComponent(first.nextCursor ?? "");
		const second = await list(`?limit=2&cursor=${cursor}`);
		expect(second.items.map((v) => v.title)).toEqual(["Third"]);
		expect(second.nextCursor).toBeNull();
		const bad = await call("GET", `${PATH}?cursor=nope`, { user: staff.mod });
		expect(`${bad.status} ${await errorCode(bad)}`).toBe("400 INVALID_CURSOR");
	});

	test("one category at a time", async () => {
		await seedVote("Broken door", 3, { category: "bug" });
		await seedVote("New map", 2, { category: "suggestion" });
		await seedVote("Best class", 1);
		expect(await titles("?category=bug")).toEqual(["Broken door"]);
		expect(await titles("?category=suggestion")).toEqual(["New map"]);
		expect(await titles("?category=none")).toEqual(["Best class"]);
	});

	test("shows who asked and the answers, tickets not counted", async () => {
		const player = await makeUser("user", "Asker");
		const id = await seedVote("Which map?", 1, { userId: player.id });
		const optionId = new mongoose.Types.ObjectId();
		await VoteResultModel.create([
			{ optionId, userId: new mongoose.Types.ObjectId(), voteId: id },
			{
				optionId,
				userId: new mongoose.Types.ObjectId(),
				voteId: id,
				votingTicket: true,
			},
		]);
		const [vote] = (await list()).items;
		expect(vote).toMatchObject({
			author: { id: player.id, name: "Asker", steamId: player.steamId },
			category: "none",
			endsAt: null,
			id,
			votes: 1,
		});
	});
});

describe("the question and the answers", () => {
	/** Two people for Yes, one ticket on No. */
	async function seedAnswered(over: Record<string, unknown> = {}) {
		const id = await seedVote("Night maps?", 1, {
			description: "Two **dark** maps a week.",
			...over,
		});
		const [yes, no] = await VoteOptionModel.create([
			{ position: 0, text: "Yes", voteId: id },
			{ position: 1, text: "No", voteId: id },
		]);
		const answer = (optionId: unknown, votingTicket = false) => ({
			optionId: String(optionId),
			userId: new mongoose.Types.ObjectId(),
			voteId: id,
			votingTicket,
		});
		await VoteResultModel.create([
			answer(yes?._id),
			answer(yes?._id),
			answer(no?._id, true),
		]);
		return id;
	}

	test("staff read them without voting first", async () => {
		await seedAnswered();
		const [vote] = (await list()).items;
		expect(vote?.descriptionHtml).toContain("<strong>dark</strong>");
		expect(vote?.options.map((o) => o.text)).toEqual(["Yes", "No"]);
		expect(
			vote?.results?.map((r) => [r.text, r.count, r.percentage, r.ticketCount])
		).toEqual([
			["Yes", 2, 100, 0],
			["No", 0, 0, 1],
		]);
		expect(vote?.results?.map((r) => r.winner)).toEqual([true, false]);
	});

	test("a vote of the old site shows no escapes; a new one stays as written", async () => {
		const old = await seedVote("Don\\'t close it", 2, {
			description: "It\\'s fun.\\r\\nKeep it.",
			legacyId: 7,
		});
		await VoteOptionModel.create({
			legacyId: 8,
			text: "I don\\'t mind",
			voteId: old,
		});
		await seedVote("C:\\new and \\'quoted\\'", 1);
		const [first, second] = (await list()).items;
		expect(first?.title).toBe("Don't close it");
		expect(first?.descriptionHtml).not.toContain("\\");
		expect(first?.descriptionHtml).toContain("Keep it.");
		expect(first?.options.map((o) => o.text)).toEqual(["I don't mind"]);
		expect(second?.title).toBe("C:\\new and \\'quoted\\'");
	});

	test("the results stay hidden while players bet on them", async () => {
		const id = await seedAnswered();
		await VoteBetPoolModel.collection.insertOne({
			status: "open",
			voteId: new mongoose.Types.ObjectId(id),
		});
		const [vote] = (await list()).items;
		expect(vote?.results).toBeNull();
		expect(vote?.options).toHaveLength(2);
		expect(vote?.votes).toBe(2);
	});
});

describe("reviewing one", () => {
	test("accepting or closing it takes it off the queue", async () => {
		const player = await makeUser("user");
		const accepted = await seedVote("Good one", 2, { userId: player.id });
		const closed = await seedVote("Off topic", 1, { userId: player.id });
		const votes = "/api/workshop/votes";
		const accept = await call("POST", `${votes}/${accepted}/accept`, {
			user: staff.mod,
		});
		expect(accept.status).toBe(200);
		expect(await titles()).toEqual(["Off topic"]);
		const close = await call("POST", `${votes}/${closed}/close`, {
			body: { reason: "Not about the servers" },
			user: staff.mod,
		});
		expect(close.status).toBe(200);
		expect(await titles()).toEqual([]);
		expect(await waiting()).toBe(0);
	});
});

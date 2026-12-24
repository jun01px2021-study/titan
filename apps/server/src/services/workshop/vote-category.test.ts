// bun test apps/server/src/services/workshop/vote-category.test.ts
// Vote category (#399): bug, suggestion or none. Runs against the local
// replica set (transactions) in a throwaway database.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import {
	createDb,
	InventoryItemModel,
	mongoose,
	ProfileModel,
	StoreItemModel,
	VOTING_TICKET_LEGACY_ITEM_ID,
	type VoteCategory,
	VoteModel,
	VoteOptionModel,
} from "@hype/db";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";
import type { Actor, ObjectId } from "./common";
import { getVoteDetail, listVotes } from "./vote-queries";
import { categoryOf } from "./vote-rules";
import { createVote, updateVote, type VoteInput } from "./votes";

let ticketItemId: ObjectId;

async function makeUser(): Promise<Actor> {
	const userId = new mongoose.Types.ObjectId();
	const steamId = String(
		76_561_198_000_000_000n + BigInt(Math.floor(Math.random() * 1e9))
	);
	await ProfileModel.create({ name: "tester", steamId, userId });
	await InventoryItemModel.create({
		itemId: ticketItemId,
		quantity: 1,
		steamId,
		userId,
	});
	return { id: String(userId), role: "user", steamId };
}

const voteInput = (over: Partial<VoteInput> = {}): VoteInput => ({
	allowMultiple: false,
	allowVotingTickets: false,
	banner: "",
	description: "",
	endsAt: null,
	options: ["A", "B"],
	tags: [],
	title: "Question?",
	...over,
});

/** Insert a vote directly (no ticket cost). */
async function seedVote(over: Record<string, unknown> = {}) {
	const vote = await VoteModel.create({
		title: "Seeded",
		userId: new mongoose.Types.ObjectId(),
		...over,
	});
	await VoteOptionModel.create({ position: 0, text: "A", voteId: vote._id });
	return vote;
}

beforeAll(async () => {
	await createDb({ DATABASE_URL: SERVER_TEST_DB_URL, NODE_ENV: "test" });
	await resetTestDatabase();
	const ticket = await StoreItemModel.create({
		legacyId: VOTING_TICKET_LEGACY_ITEM_ID,
		name: "Voting Ticket",
	});
	ticketItemId = ticket._id;
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

beforeEach(async () => {
	await Promise.all([VoteModel.deleteMany({}), VoteOptionModel.deleteMany({})]);
});

describe("vote category", () => {
	test("categoryOf: bug and suggestion as stored, anything else none", () => {
		expect(categoryOf({ category: "bug" })).toBe("bug");
		expect(categoryOf({ category: "suggestion" })).toBe("suggestion");
		expect(categoryOf({ category: "none" })).toBe("none");
		expect(categoryOf({})).toBe("none");
		expect(categoryOf({ category: null })).toBe("none");
	});

	test("stored on create and edit, shown on the board and the detail", async () => {
		const actor = await makeUser();
		const { id } = await createVote(actor, voteInput({ category: "bug" }));
		expect((await VoteModel.findById(id).lean())?.category).toBe("bug");
		await updateVote(actor, id, voteInput({ category: "suggestion" }));
		const detail = await getVoteDetail(id, actor, { countView: false });
		expect(detail.vote.category).toBe("suggestion");
		expect((await listVotes(actor)).open[0]?.category).toBe("suggestion");
	});

	test("an edit that leaves the category out keeps it", async () => {
		const actor = await makeUser();
		const { id } = await createVote(actor, voteInput({ category: "bug" }));
		await updateVote(actor, id, voteInput({ title: "Still broken?" }));
		expect(await VoteModel.findById(id).lean()).toMatchObject({
			category: "bug",
			title: "Still broken?",
		});
	});

	test("a vote made without a category is none", async () => {
		const actor = await makeUser();
		const { id } = await createVote(actor, voteInput());
		expect((await VoteModel.findById(id).lean())?.category).toBe("none");
	});

	test("the board filters by category; votes without one count as none", async () => {
		await seedVote({ category: "bug", title: "Bug vote" });
		await seedVote({ category: "suggestion", title: "Idea vote" });
		await seedVote({ title: "Plain vote" });
		// A vote from before the field: nothing stored.
		const legacy = await seedVote({ title: "Old vote" });
		await VoteModel.collection.updateOne(
			{ _id: legacy._id },
			{ $unset: { category: "" } }
		);
		const titles = async (category?: VoteCategory) =>
			(await listVotes(null, undefined, category)).open
				.map((c) => c.title)
				.sort();
		expect(await titles("bug")).toEqual(["Bug vote"]);
		expect(await titles("suggestion")).toEqual(["Idea vote"]);
		expect(await titles("none")).toEqual(["Old vote", "Plain vote"]);
		expect(await titles()).toHaveLength(4);
		const old = (await listVotes(null)).open.find(
			(c) => c.title === "Old vote"
		);
		expect(old?.category).toBe("none");
	});
});

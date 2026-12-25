// bun test apps/server/src/services/workshop/vote-quiz.test.ts
// Quiz votes (#394): who sets the correct answer and the reward, that nobody
// can read or work out the answer before the end, and what locks when.
import { beforeEach, describe, expect, test } from "bun:test";
import {
	InventoryItemModel,
	StoreItemModel,
	VOTING_TICKET_LEGACY_ITEM_ID,
	VoteModel,
	VoteOptionModel,
	VoteQuizModel,
} from "@hype/db";

import {
	clearCollections,
	codeOf,
	makeUser,
	setupTestDb,
	type TestUser,
} from "../casino/test-helpers";
import type { Actor } from "./common";
import { player, type SeededVote, staffer } from "./vote-bet.fixtures";
import { getVoteDetail, listMyVotes, listVotes } from "./vote-queries";
import {
	pick,
	quizRow,
	root,
	seedQuiz,
	voteInput,
} from "./vote-quiz.fixtures";
import { createVote, updateVote, type VoteInput } from "./votes";

setupTestDb("vote-quiz");

const HOUR = 3_600_000;
let author: TestUser;
let ann: TestUser;

beforeEach(async () => {
	await clearCollections();
	author = await makeUser();
	ann = await makeUser();
});

async function create(actor: Actor, over: Partial<VoteInput>) {
	const legacyId = VOTING_TICKET_LEGACY_ITEM_ID;
	const item =
		(await StoreItemModel.findOne({ legacyId })) ??
		(await StoreItemModel.create({ legacyId, name: "Voting Ticket" }));
	await InventoryItemModel.create({
		itemId: item._id,
		quantity: 1,
		steamId: actor.steamId ?? "1",
		userId: actor.id,
	});
	return (await createVote(actor, voteInput(over))).id;
}

const edit = (vote: SeededVote, over: Partial<VoteInput>, actor?: Actor) =>
	updateVote(
		actor ?? player(author),
		vote.id,
		voteInput({ endsAt: vote.endsAt, ...over })
	);

/** Text of the option stored as the correct answer. */
async function answerText(voteId: string) {
	const quiz = await quizRow(voteId);
	return (await VoteOptionModel.findById(quiz?.optionId).lean())?.text;
}

const quizFor = async (id: string, actor: Actor | null) =>
	(await getVoteDetail(id, actor)).quiz;

const HIDDEN = { answer: null, paid: null, reward: 0, right: null };

describe("a new quiz", () => {
	test("keeps the picked option, counted with the empty rows", async () => {
		const id = await create(player(author), {
			options: ["", " A ", "B"],
			quiz: { correctOption: 1 },
		});
		expect(await answerText(id)).toBe("A");
		const vote = await VoteModel.findById(id).lean();
		expect((await quizRow(id))?.endsAt).toEqual(vote?.endsAt as Date);
	});

	test("only root sets a reward", async () => {
		const quiz = { correctOption: 0, reward: 500 };
		const mine = await create(player(author), { quiz });
		expect((await quizRow(mine))?.reward).toBe(0);
		const staff = await create({ ...player(ann), role: "mod" }, { quiz });
		expect((await quizRow(staff))?.reward).toBe(0);
		const owner = await create({ ...player(ann), role: "root" }, { quiz });
		expect((await quizRow(owner))?.reward).toBe(500);
	});

	test("needs an end, one choice, different options and an answer", async () => {
		const quiz = { correctOption: 0 };
		const refused = (over: Partial<VoteInput>) =>
			codeOf(createVote(player(author), voteInput({ quiz, ...over })));
		expect(await refused({ endsAt: null })).toBe("QUIZ_RULES");
		expect(await refused({ allowMultiple: true })).toBe("QUIZ_RULES");
		expect(await refused({ options: ["A"] })).toBe("QUIZ_RULES");
		expect(await refused({ options: ["A", "A "] })).toBe("QUIZ_RULES");
		expect(await refused({ quiz: {} })).toBe("PICK_CORRECT_ANSWER");
		expect(await refused({ quiz: { correctOption: 9 } })).toBe(
			"PICK_CORRECT_ANSWER"
		);
		expect(await VoteModel.countDocuments()).toBe(0);
	});

	test("a vote without one stays as it was", async () => {
		const id = await create(player(author), {});
		expect(await quizFor(id, player(author))).toBeNull();
		expect(await VoteQuizModel.countDocuments()).toBe(0);
	});
});

describe("before the end", () => {
	test("no answer of the API tells the correct option to anybody", async () => {
		const vote = await seedQuiz(author);
		await pick(ann, vote, vote.a);
		for (const actor of [
			null,
			player(ann),
			player(author),
			staffer(),
			root(),
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one viewer at a time
			expect(await quizFor(vote.id, actor)).toEqual(HIDDEN);
			const board = await listVotes(actor);
			expect(board.open.map((card) => card.quiz)).toEqual([{ reward: 0 }]);
		}
		const mine = await listMyVotes(player(author), { limit: 10 });
		expect(JSON.stringify(mine)).not.toContain(vote.a);
	});

	test("an edit without the answer keeps it, also in another order", async () => {
		const vote = await seedQuiz(author);
		const answer = await edit(vote, {
			options: ["C", "B", "A"],
			title: "Which one?",
		});
		expect(answer).toEqual({ id: vote.id });
		expect(await answerText(vote.id)).toBe("A");
		expect(await quizFor(vote.id, player(author))).toEqual(HIDDEN);
	});

	test("other options need the answer again, whichever one changed", async () => {
		const vote = await seedQuiz(author);
		for (const options of [
			["A", "B", "D"],
			["D", "B", "C"],
			["A", "B"],
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one edit at a time
			expect(await codeOf(edit(vote, { options }))).toBe("PICK_CORRECT_ANSWER");
		}
		await edit(vote, { options: ["A", "D"], quiz: { correctOption: 1 } });
		expect(await answerText(vote.id)).toBe("D");
	});

	test("a moderator who picks the answer is noted next to the author", async () => {
		const vote = await seedQuiz(author);
		const mod = staffer();
		await edit(vote, { quiz: { correctOption: 1 } }, mod);
		expect((await quizRow(vote.id))?.answerBy.map(String)).toEqual([
			author.id,
			mod.id,
		]);
	});

	test("the author's edit keeps the reward root set", async () => {
		const vote = await seedQuiz(author);
		await edit(vote, { quiz: { reward: 300 } }, root());
		await edit(vote, { quiz: { correctOption: 1, reward: 90_000 } });
		expect((await quizRow(vote.id))?.reward).toBe(300);
	});

	test("without votes it can be turned off and on, and its end can move", async () => {
		const vote = await seedQuiz(author);
		await edit(vote, { quiz: null });
		expect(await quizRow(vote.id)).toBeNull();
		await edit(vote, { quiz: { correctOption: 2 } });
		expect(await answerText(vote.id)).toBe("C");
		const endsAt = new Date(vote.endsAt.getTime() + HOUR);
		await edit(vote, { endsAt });
		expect((await quizRow(vote.id))?.endsAt).toEqual(endsAt);
	});
});

describe("after the first vote", () => {
	test("the quiz is locked, and a refusal does not tell the answer", async () => {
		const vote = await seedQuiz(author);
		await pick(ann, vote, vote.b);
		for (const quiz of [
			null,
			{ correctOption: 0 },
			{ correctOption: 1 },
			{ reward: 5 },
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one edit at a time
			expect(await codeOf(edit(vote, { quiz }, root()))).toBe("QUIZ_LOCKED");
		}
		await edit(vote, { description: "More text" });
		expect(await answerText(vote.id)).toBe("A");
	});

	test("a vote does not become a quiz", async () => {
		const vote = await seedQuiz(author);
		await VoteQuizModel.deleteMany({});
		await pick(ann, vote, vote.b);
		expect(await codeOf(edit(vote, { quiz: { correctOption: 0 } }))).toBe(
			"QUIZ_LOCKED"
		);
	});

	test("a voter cannot vote again", async () => {
		const vote = await seedQuiz(author);
		await pick(ann, vote, vote.b);
		expect(await codeOf(pick(ann, vote, vote.a))).toBe("ALREADY_VOTED");
	});
});

describe("after the end", () => {
	test("an edit cannot open the vote again", async () => {
		const endsAt = new Date(Date.now() - 1000);
		const vote = await seedQuiz(author, { endsAt });
		await VoteQuizModel.updateOne({ voteId: vote.id }, { $set: { endsAt } });
		const same = { endsAt };
		const later = new Date(Date.now() + HOUR);
		const refused = (over: Partial<VoteInput>) =>
			codeOf(edit(vote, { ...same, ...over }));
		expect(await refused({ endsAt: later })).toBe("QUIZ_OVER");
		expect(await refused({ endsAt: null })).toBe("QUIZ_OVER");
		expect(await refused({ options: ["A", "D"] })).toBe("QUIZ_OVER");
		expect(await refused({ quiz: { correctOption: 1 } })).toBe("QUIZ_OVER");
		await edit(vote, { ...same, title: "Fixed a typo" });
		expect((await quizFor(vote.id, null))?.answer?.text).toBe("A");
	});
});

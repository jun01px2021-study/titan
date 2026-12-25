// bun test apps/server/src/services/workshop/vote-quiz-settle.test.ts
// The end of a quiz vote (#394): the answer shows, and everybody who picked it
// gets the reward, once, whatever ends the vote and however often the job runs.
import { beforeEach, describe, expect, test } from "bun:test";
import {
	mongoose,
	NotificationModel,
	ProfileModel,
	VoteResultModel,
} from "@hype/db";

import {
	clearCollections,
	codeOf,
	makeUser,
	profileOf,
	setupTestDb,
	type TestUser,
} from "../casino/test-helpers";
import {
	afterEnd,
	ledgerOf,
	player,
	type SeededVote,
	staffer,
} from "./vote-bet.fixtures";
import { getVoteDetail } from "./vote-queries";
import { pick, quizRow, seedQuiz } from "./vote-quiz.fixtures";
import { payVoteQuizzes } from "./vote-quiz-settle";
import { acceptVote, closeVote, deleteVote } from "./votes";

setupTestDb("vote-quiz-settle");

const REWARD = 500;
let author: TestUser;
let ann: TestUser;
let bob: TestUser;
let vote: SeededVote;

/** Ann picks the correct option A, Bob picks B. */
beforeEach(async () => {
	await clearCollections();
	author = await makeUser();
	ann = await makeUser();
	bob = await makeUser();
	vote = await seedQuiz(author, { reward: REWARD });
	await pick(ann, vote, vote.a);
	await pick(bob, vote, vote.b);
});

const quizFor = async (user: TestUser | null) =>
	(await getVoteDetail(vote.id, user ? player(user) : null)).quiz;
const PAID = [["vote.quiz", REWARD]];

describe("at the end date", () => {
	test("who picked the answer is paid once, however often the job runs", async () => {
		const now = afterEnd(vote);
		const runs = await Promise.all([
			payVoteQuizzes(now),
			payVoteQuizzes(now),
			payVoteQuizzes(now),
		]);
		expect(runs.reduce((sum, run) => sum + run.paid, 0)).toBe(1);
		expect(await payVoteQuizzes(now)).toEqual({
			failed: [],
			paid: 0,
			settled: 0,
		});
		expect(await ledgerOf(ann)).toEqual(PAID);
		expect((await profileOf(ann.id))?.credits).toBe(REWARD);
		expect(await ledgerOf(bob)).toEqual([]);
		expect((await quizRow(vote.id))?.status).toBe("settled");
		const told = await NotificationModel.find({ type: "vote.quiz" }).lean();
		expect(told.map((row) => String(row.recipientId))).toEqual([ann.id]);
	});

	test("the page shows the answer and who had it right", async () => {
		await payVoteQuizzes(afterEnd(vote));
		const answer = { optionId: vote.a, text: "A" };
		const shown = { answer, paid: null, reward: REWARD };
		expect(await quizFor(ann)).toEqual({ ...shown, paid: REWARD, right: true });
		expect(await quizFor(bob)).toEqual({ ...shown, right: false });
		expect(await quizFor(null)).toEqual({ ...shown, right: null });
	});

	test("not a moment before it", async () => {
		const before = new Date(vote.endsAt.getTime() - 1);
		expect((await payVoteQuizzes(before)).settled).toBe(0);
		expect((await quizFor(ann))?.answer).toBeNull();
		expect((await payVoteQuizzes(vote.endsAt)).settled).toBe(1);
	});

	test("a run that was cut off pays the rest", async () => {
		const cat = await makeUser();
		await pick(cat, vote, vote.a);
		// Cat's reward was paid and noted, then the run stopped.
		await VoteResultModel.updateOne(
			{ userId: cat.userId },
			{ $set: { quizReward: REWARD } }
		);
		expect((await payVoteQuizzes(afterEnd(vote))).paid).toBe(1);
		expect(await ledgerOf(ann)).toEqual(PAID);
		expect(await ledgerOf(cat)).toEqual([]);
	});

	test("nothing for the author, extra votes with tickets or a deleted player", async () => {
		await pick(author, vote, vote.a);
		await VoteResultModel.create({
			createdAt: new Date(),
			optionId: new mongoose.Types.ObjectId(vote.a),
			userId: bob.userId,
			voteId: new mongoose.Types.ObjectId(vote.id),
			votingTicket: true,
		});
		const gone = await makeUser();
		await pick(gone, vote, vote.a);
		await ProfileModel.deleteOne({ userId: gone.userId });
		expect(await payVoteQuizzes(afterEnd(vote))).toEqual({
			failed: [],
			paid: 1,
			settled: 1,
		});
		expect(await ledgerOf(author)).toEqual([]);
		expect(await ledgerOf(bob)).toEqual([]);
		expect((await quizFor(author))?.right).toBe(true);
	});
});

describe("before the end date", () => {
	test("closing or accepting the vote shows the answer and pays", async () => {
		await closeVote(player(author), vote.id, "Done");
		expect((await quizFor(bob))?.answer?.text).toBe("A");
		const cat = await makeUser();
		expect(await codeOf(pick(cat, vote, vote.a))).toBe("VOTE_CLOSED");
		await acceptVote(staffer(), vote.id);
		expect((await payVoteQuizzes()).paid).toBe(1);
		expect((await payVoteQuizzes()).paid).toBe(0);
		expect(await ledgerOf(ann)).toEqual(PAID);
	});

	test("deleting it shows and pays nothing", async () => {
		await deleteVote(player(author), vote.id, "Wrong answer", false);
		expect((await getVoteDetail(vote.id, staffer())).quiz).toBeNull();
		expect((await payVoteQuizzes(afterEnd(vote))).paid).toBe(0);
		expect(await ledgerOf(ann)).toEqual([]);
		expect((await quizRow(vote.id))?.status).toBe("cancelled");
	});
});

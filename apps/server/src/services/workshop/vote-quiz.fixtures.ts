// Quiz votes for the tests of #394: a seeded vote with options A, B and C whose
// correct answer is A, and the edit its author sends.
import { mongoose, VoteQuizModel } from "@hype/db";

import type { TestUser } from "../casino/test-helpers";
import type { Actor } from "./common";
import { player, type SeededVote, seedVote } from "./vote-bet.fixtures";
import { castVote, type VoteInput } from "./votes";

const { ObjectId } = mongoose.Types;

export const root = (): Actor => ({
	id: String(new ObjectId()),
	role: "root",
	steamId: null,
});

/** An open quiz by `author` whose answer is A. */
export async function seedQuiz(
	author: TestUser,
	{ reward = 0, ...over }: Record<string, unknown> & { reward?: number } = {}
): Promise<SeededVote> {
	const vote = await seedVote({ userId: author.userId, ...over }, false);
	await VoteQuizModel.create({
		answerBy: [author.userId],
		createdAt: new Date(),
		endsAt: vote.endsAt,
		optionId: new ObjectId(vote.a),
		reward,
		voteId: new ObjectId(vote.id),
	});
	return vote;
}

export const quizRow = (voteId: string) =>
	VoteQuizModel.findOne({ voteId }).lean();

export const pick = (user: TestUser, vote: SeededVote, optionId: string) =>
	castVote(player(user), vote.id, { optionIds: [optionId], ticket: false });

export const voteInput = (over: Partial<VoteInput> = {}): VoteInput => ({
	allowMultiple: false,
	allowVotingTickets: false,
	banner: "",
	description: "",
	endsAt: new Date(Date.now() + 72 * 3_600_000),
	options: ["A", "B", "C"],
	tags: [],
	title: "Which map?",
	...over,
});

// The quiz of a vote as players see it (#394). This is the only place that
// hands out the correct answer, and only once the quiz is over: until then
// nobody gets it, the author of the vote and staff included.
import type { VoteQuizView } from "@hype/contracts/workshop";
import { VoteOptionModel, VoteQuizModel } from "@hype/db";

import type { ObjectId } from "./common";
import type { QuizRow } from "./vote-quiz";
import { isQuizOver } from "./vote-quiz-rules";
import { type OptionRow, voteText } from "./vote-rules";

export const quizOf = (voteId: ObjectId) =>
	VoteQuizModel.findOne({ voteId }).lean<QuizRow>();

/** `ballot`: the viewer's normal vote; extra votes with tickets are no answer. */
export function voteQuizView(
	quiz: QuizRow | null,
	vote: { deleted?: boolean | null; result?: string | null },
	options: readonly OptionRow[],
	ballot?: { optionId: ObjectId; quizReward?: number | null }
): VoteQuizView | null {
	if (!quiz || quiz.status === "cancelled") {
		return null;
	}
	const { reward } = quiz;
	if (!isQuizOver(quiz, vote)) {
		return { answer: null, paid: null, reward, right: null };
	}
	const optionId = String(quiz.optionId);
	const text = options.find((option) => option.id === optionId)?.text ?? "";
	return {
		answer: { optionId, text },
		paid: ballot?.quizReward ?? null,
		reward,
		right: ballot ? String(ballot.optionId) === optionId : null,
	};
}

/** Which votes of a list are a quiz, and what a correct answer pays. */
export async function quizzesByVote(
	voteIds: ObjectId[]
): Promise<Map<string, { reward: number }>> {
	const rows = await VoteQuizModel.find(
		{ status: { $ne: "cancelled" }, voteId: { $in: voteIds } },
		{ reward: 1, voteId: 1 }
	).lean();
	return new Map(
		rows.map(({ reward, voteId }) => [String(voteId), { reward }])
	);
}

/** The correct answer for the notice about the result; null while it is hidden. */
export async function shownAnswerOf(
	vote: { _id: ObjectId; deleted?: boolean | null; result?: string | null },
	now: Date
): Promise<string | null> {
	const quiz = await quizOf(vote._id);
	if (!(quiz && isQuizOver(quiz, vote, now.getTime()))) {
		return null;
	}
	const option = await VoteOptionModel.findById(quiz.optionId).lean();
	return option ? voteText(option, option.text) : null;
}

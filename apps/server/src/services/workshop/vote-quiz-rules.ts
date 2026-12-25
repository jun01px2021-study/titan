// Pure rules of quiz votes (#394, no DB access): what a quiz needs, which
// option is the answer, and when the answer may be shown.
import type { VOTE_QUIZ_STATUSES } from "@hype/db";

import { WorkshopError } from "./common";
import { isResolved } from "./vote-rules";

export type VoteQuizStatus = (typeof VOTE_QUIZ_STATUSES)[number];

/** The quiz part of a create or an edit. */
export interface QuizInput {
	/** Place in the `options` sent with it. Left out on an edit: unchanged. */
	correctOption?: number;
	/** Cents; honoured only for root ("master"). */
	reward?: number;
}

export interface QuizTerms {
	allowMultiple: boolean;
	endsAt: Date | null;
	options: readonly string[];
}

/** Said for any change of the list, so an edit cannot be used to find the answer. */
export const pickAnswerError = () =>
	new WorkshopError(
		422,
		"PICK_CORRECT_ANSWER",
		"Pick the correct answer of the quiz among the options"
	);

export const quizLockedError = () =>
	new WorkshopError(
		409,
		"QUIZ_LOCKED",
		"Players already voted, so the quiz and its correct answer cannot change"
	);

export const quizOverError = () =>
	new WorkshopError(
		409,
		"QUIZ_OVER",
		"The quiz is over, so its options, its correct answer and its end date cannot change"
	);

const rulesError = (message: string) =>
	new WorkshopError(422, "QUIZ_RULES", message);

/** Refuse a vote that cannot be a quiz; the end date it has otherwise. */
export function quizEnd({ allowMultiple, endsAt, options }: QuizTerms): Date {
	if (!endsAt) {
		throw rulesError("A quiz needs an end date: the answer shows after it");
	}
	// Whoever picks every option would always be right.
	if (allowMultiple) {
		throw rulesError("A quiz cannot be multiple choice");
	}
	if (options.length < 2) {
		throw rulesError("A quiz needs at least two options");
	}
	if (new Set(options).size !== options.length) {
		throw rulesError("The options of a quiz have to be different");
	}
	return endsAt;
}

/** Text of the option picked as the answer; `options` as they were sent. */
export function answerOf(options: readonly string[], place?: number): string {
	const answer = place === undefined ? "" : options[place]?.trim();
	if (!answer) {
		throw pickAnswerError();
	}
	return answer;
}

/** The same options in any order (those of a quiz are all different). */
export const sameOptions = (a: readonly string[], b: readonly string[]) =>
	a.length === b.length && a.every((text) => b.includes(text));

/**
 * May the answer be shown? Decided by the record of the quiz: its end cannot
 * move any more once it passed, so an answer that was shown stays shown.
 */
export function isQuizOver(
	quiz: { endsAt: Date; status: VoteQuizStatus },
	vote: { deleted?: boolean | null; result?: string | null },
	now = Date.now()
): boolean {
	if (quiz.status === "open") {
		return (
			!vote.deleted && (quiz.endsAt.getTime() <= now || isResolved(vote.result))
		);
	}
	return quiz.status !== "cancelled";
}

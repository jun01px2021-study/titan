// The quiz of a vote (#394) on create and edit. The answer is stored apart from
// the vote, and no answer of the API tells it to anybody before the vote is
// over: an edit form only hears that there is one. It locks with the first
// vote, like the options.
import { VoteModel, VoteOptionModel, VoteQuizModel } from "@hype/db";

import {
	type Actor,
	type ClientSession,
	isMaster,
	type ObjectId,
	toObjectId,
	WorkshopError,
} from "./common";
import {
	answerOf,
	pickAnswerError,
	type QuizInput,
	quizEnd,
	quizLockedError,
	quizOverError,
	sameOptions,
	type VoteQuizStatus,
} from "./vote-quiz-rules";
import { isResolved } from "./vote-rules";

/** The edit form sends the end without its seconds. */
const MINUTE_MS = 60_000;

export interface QuizRow {
	_id: ObjectId;
	answerBy: ObjectId[];
	endsAt: Date;
	optionId: ObjectId;
	reward: number;
	status: VoteQuizStatus;
	voteId: ObjectId;
}

/** What a create or an edit sends. */
interface QuizEdit {
	allowMultiple: boolean;
	/** As they were sent: `correctOption` counts in these. */
	options: string[];
	/** null turns the quiz off; left out on an edit: unchanged. */
	quiz?: QuizInput | null;
}

/** How the vote is saved: its end, its options and the votes it has. */
interface EditedVote {
	endsAt: Date | null;
	options: readonly string[];
	responses: number;
}

export interface QuizPlan {
	/** Text of the correct option: an edit gives the options new ids. */
	answer: string;
	endsAt: Date;
	/** The quiz is over: only the id of its answer may still move along. */
	over: boolean;
	/** The one who saves it picked the answer. */
	picked: boolean;
	reward: number;
}

/**
 * Credits of a reward are made by the server, as those of a vote's payout, so
 * the same one person may set them: root. Null for everybody else.
 */
const rewardOf = (actor: Actor, quiz?: QuizInput | null): number | null =>
	isMaster(actor.role) ? (quiz?.reward ?? null) : null;

/** The quiz of a new vote, or the first one of an edited vote; null without. */
export function newQuiz(
	actor: Actor,
	{ allowMultiple, options: sent, quiz }: QuizEdit,
	{ endsAt, options }: Omit<EditedVote, "responses">
): QuizPlan | null {
	if (!quiz) {
		return null;
	}
	return {
		answer: answerOf(sent, quiz.correctOption),
		endsAt: quizEnd({ allowMultiple, endsAt, options }),
		over: false,
		picked: true,
		reward: rewardOf(actor, quiz) ?? 0,
	};
}

interface StoredQuiz {
	answer: string;
	/** The end of the vote as stored; the quiz itself can be over before it. */
	endsAt: Date | null;
	options: readonly string[];
	over: boolean;
	reward: number;
}

/** An open quiz nobody voted on yet: everything of it may change. */
function changedQuiz(
	actor: Actor,
	edit: QuizEdit,
	{ endsAt, options }: EditedVote,
	stored: StoredQuiz
): QuizPlan | null {
	const { allowMultiple, options: sent, quiz } = edit;
	if (quiz === null) {
		return null;
	}
	const picked = quiz?.correctOption !== undefined;
	if (!(picked || sameOptions(options, stored.options))) {
		throw pickAnswerError();
	}
	return {
		answer: picked ? answerOf(sent, quiz?.correctOption) : stored.answer,
		endsAt: quizEnd({ allowMultiple, endsAt, options }),
		over: false,
		picked,
		reward: rewardOf(actor, quiz) ?? stored.reward,
	};
}

const isMoved = (from: Date | null | undefined, to: Date | null) =>
	!(from && to) || Math.abs(from.getTime() - to.getTime()) >= MINUTE_MS;

/** A quiz with votes, or one that is over: it stays as it is. */
function keptQuiz(
	{ allowMultiple, quiz }: QuizEdit,
	saved: EditedVote,
	{ answer, options, over, reward, ...stored }: StoredQuiz
): QuizPlan {
	// Also for the same answer: a refusal must not say whether it is right.
	if (quiz !== undefined) {
		throw over ? quizOverError() : quizLockedError();
	}
	// Else an edit could open the vote again after everybody saw the answer.
	if (
		over &&
		(isMoved(stored.endsAt, saved.endsAt) ||
			(saved.responses === 0 && !sameOptions(saved.options, options)))
	) {
		throw quizOverError();
	}
	const endsAt = over ? stored.endsAt : saved.endsAt;
	return {
		answer,
		endsAt: quizEnd({ allowMultiple, endsAt, options }),
		over,
		picked: false,
		reward,
	};
}

/**
 * The quiz of a vote after an edit, null for none. Refuses an edit that changes
 * the quiz after the first vote, or that would open it again once it is over.
 */
export async function editedQuiz(
	voteId: ObjectId,
	actor: Actor,
	edit: QuizEdit,
	saved: EditedVote,
	session: ClientSession
): Promise<QuizPlan | null> {
	const quiz = await VoteQuizModel.findOne({ voteId })
		.session(session)
		.lean<QuizRow>();
	if (quiz?.status === "cancelled" || !(quiz || edit.quiz)) {
		return null;
	}
	const vote = await VoteModel.findById(voteId).session(session).lean();
	if (!quiz) {
		if (saved.responses > 0) {
			throw quizLockedError();
		}
		if (isResolved(vote?.result)) {
			throw new WorkshopError(409, "VOTE_CLOSED", "This vote is closed");
		}
		return newQuiz(actor, edit, saved);
	}
	const rows = await VoteOptionModel.find({ voteId }, { text: 1 })
		.session(session)
		.lean();
	const stored: StoredQuiz = {
		answer:
			rows.find((row) => String(row._id) === String(quiz.optionId))?.text ?? "",
		endsAt: vote?.endsAt ?? null,
		options: rows.map((row) => row.text),
		over: quiz.status !== "open" || quiz.endsAt <= new Date(),
		reward: quiz.reward,
	};
	return stored.over || saved.responses > 0
		? keptQuiz(edit, saved, stored)
		: changedQuiz(actor, edit, saved, stored);
}

/**
 * Store the quiz, or take it off, after the options of the vote are saved. An
 * edit writes it every time, so it never passes a ballot or the end.
 */
export async function saveQuiz(
	voteId: ObjectId,
	actor: Actor,
	plan: QuizPlan | null,
	session: ClientSession
): Promise<void> {
	if (!plan) {
		await VoteQuizModel.deleteOne({ status: "open", voteId }, { session });
		return;
	}
	const { answer, endsAt, over, picked, reward } = plan;
	const option = await VoteOptionModel.findOne(
		{ text: answer, voteId },
		{ _id: 1 }
	)
		.session(session)
		.lean();
	if (!option) {
		throw pickAnswerError();
	}
	const optionId = option._id;
	const userId = toObjectId(actor.id);
	const { matchedCount } = await VoteQuizModel.updateOne(
		{ voteId },
		{
			$set: over ? { optionId } : { endsAt, optionId, reward },
			...(picked ? { $addToSet: { answerBy: userId } } : {}),
		},
		{ session }
	);
	if (matchedCount === 0) {
		await VoteQuizModel.create(
			[
				{
					answerBy: [userId],
					createdAt: new Date(),
					endsAt,
					optionId,
					reward,
					voteId,
				},
			],
			{ session }
		);
	}
}

// The correct answer of a community vote that is a quiz (#394). It is a record
// of its own, never a field of the vote or its options, so nothing that reads
// or sends a vote can give the answer away before the vote is over.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

/**
 * `paying`: the vote is over, the answer shows and the rewards are being paid.
 * `cancelled`: the vote was deleted before its end, so nobody gets to know.
 */
export const VOTE_QUIZ_STATUSES = [
	"open",
	"paying",
	"settled",
	"cancelled",
] as const;

const voteQuizSchema = new Schema(
	{
		/** Everybody who picked the answer: they knew it, so they get no reward. */
		answerBy: { default: [], type: [ObjectId] },
		/**
		 * Goes up with every ballot while the quiz is open, so a ballot never
		 * passes an edit or the end of the quiz: one of the two runs again.
		 */
		ballots: { default: 0, min: 0, required: true, type: Number },
		createdAt: { required: true, type: Date },
		/** The end of the vote, or when it was closed before that. */
		endsAt: { required: true, type: Date },
		/** The correct option. Leaves the server only once the vote is over. */
		optionId: { ref: "VoteOption", required: true, type: ObjectId },
		/** Integer cents for each voter who picked it; 0 = no reward. */
		reward: { default: 0, min: 0, required: true, type: Number },
		settledAt: { type: Date },
		status: {
			default: "open",
			enum: VOTE_QUIZ_STATUSES,
			required: true,
			type: String,
		},
		voteId: { ref: "Vote", required: true, type: ObjectId },
	},
	{ collection: "vote_quizzes", versionKey: false }
);
voteQuizSchema.index({ voteId: 1 }, { unique: true });
// Quizzes whose vote ended, and those with rewards still to pay.
voteQuizSchema.index({ status: 1, endsAt: 1 });

export const VoteQuizModel = defineModel("VoteQuiz", voteQuizSchema);
export type VoteQuiz = InferSchemaType<typeof voteQuizSchema>;

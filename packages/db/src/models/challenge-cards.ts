// Work package: challenge cards (#111), challenges players make in the game.
//
// A card is a name, one LAW objective and a goal. Name, objective and goal
// never change after it is made, so a run needs no copy of them. Cards give
// nothing: there is no reward field on purpose.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

/** Lifecycle (packages/contracts challenge-cards CARD_STATUSES). */
export const CHALLENGE_CARD_DB_STATUSES = [
	"open",
	"deleted",
	"removed",
] as const;

const challengeCardSchema = new Schema(
	{
		authorId: { ref: "User", required: true, type: ObjectId },
		/** Display name when it was made (sanitized). */
		authorName: { default: "", type: String },
		authorSteamId: { required: true, type: String },
		/** LAW module code, like "kill". */
		code: { required: true, type: String },
		completions: { default: 0, min: 0, type: Number },
		goal: { min: 1, required: true, type: Number },
		name: { required: true, type: String },
		/** Players who started it (once per account). */
		plays: { default: 0, min: 0, type: Number },
		ratingCount: { default: 0, min: 0, type: Number },
		/**
		 * Sort key of Top rated: the average with five 3-star votes added, so one
		 * 5-star vote does not beat a card many players like.
		 */
		ratingScore: { default: 0, type: Number },
		ratingSum: { default: 0, min: 0, type: Number },
		removedAt: { type: Date },
		removedById: { default: null, ref: "User", type: ObjectId },
		removedReason: { default: "", type: String },
		/** Lowercase words of the name and the objective, for the search. */
		search: { default: [], type: [String] },
		status: {
			default: "open",
			enum: CHALLENGE_CARD_DB_STATUSES,
			required: true,
			type: String,
		},
	},
	{ collection: "challenge_cards", timestamps: true }
);
challengeCardSchema.index({ status: 1, createdAt: -1 });
challengeCardSchema.index({ status: 1, ratingScore: -1 });
challengeCardSchema.index({ status: 1, search: 1 });
challengeCardSchema.index({ authorId: 1, createdAt: -1 });

export const ChallengeCardModel = defineModel(
	"ChallengeCard",
	challengeCardSchema
);
export type ChallengeCard = InferSchemaType<typeof challengeCardSchema>;

/** One player's progress on one card; the row stays when they stop. */
const challengeCardRunSchema = new Schema(
	{
		cardId: { ref: "ChallengeCard", required: true, type: ObjectId },
		completedAt: { type: Date },
		progress: { default: 0, min: 0, type: Number },
		/** First start: what Trending counts. */
		startedAt: { required: true, type: Date },
		status: {
			enum: ["active", "stopped", "completed"],
			required: true,
			type: String,
		},
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "challenge_card_runs", timestamps: true }
);
challengeCardRunSchema.index({ userId: 1, cardId: 1 }, { unique: true });
challengeCardRunSchema.index({ userId: 1, status: 1, completedAt: -1 });
challengeCardRunSchema.index({ cardId: 1, status: 1 });
challengeCardRunSchema.index({ startedAt: -1 });

export const ChallengeCardRunModel = defineModel(
	"ChallengeCardRun",
	challengeCardRunSchema
);
export type ChallengeCardRun = InferSchemaType<typeof challengeCardRunSchema>;

/** One rating per account and card. */
const challengeCardRatingSchema = new Schema(
	{
		cardId: { ref: "ChallengeCard", required: true, type: ObjectId },
		stars: { max: 5, min: 1, required: true, type: Number },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "challenge_card_ratings", timestamps: true }
);
challengeCardRatingSchema.index({ cardId: 1, userId: 1 }, { unique: true });
challengeCardRatingSchema.index({ userId: 1 });

export const ChallengeCardRatingModel = defineModel(
	"ChallengeCardRating",
	challengeCardRatingSchema
);
export type ChallengeCardRating = InferSchemaType<
	typeof challengeCardRatingSchema
>;

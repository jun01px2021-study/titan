// Workshop reviews: the staff vote on a Workshop submission, a mission or a
// balance change (apps/server/src/services/workshop-reviews/).
//
// - WorkshopReview: one vote. At most one is open per subject (partial unique
//   index). `proposal` is what goes live when it passes; its shape depends on
//   `kind` and only the service reads it. A change to it raises `revision` and
//   clears the votes.
// - WorkshopReviewSettings: the one settings row root edits. Defaults live in
//   `@hype/contracts/staff-votes`.
import {
	WORKSHOP_REVIEW_CHOICES,
	WORKSHOP_REVIEW_KINDS,
	WORKSHOP_REVIEW_OUTCOMES,
} from "@hype/contracts/workshop-reviews";
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";
import {
	castVoteFields,
	staffVoteFields,
	staffVoteRuleFields,
} from "../lib/staff-vote";

const { Mixed, ObjectId } = Schema.Types;

/** The one settings row (`key`). */
export const WORKSHOP_REVIEW_SETTINGS_KEY = "workshop-reviews";

const workshopReviewVoteSchema = new Schema(
	{
		...castVoteFields,
		choice: { enum: WORKSHOP_REVIEW_CHOICES, required: true, type: String },
	},
	{ _id: false }
);

const workshopReviewSchema = new Schema(
	{
		...staffVoteFields,
		/** When the last change cleared the votes, and what changed. */
		changedAt: { default: null, type: Date },
		changeNote: { default: null, maxlength: 500, type: String },
		/** Who made it: they never vote on it or decide it. */
		creatorId: { default: null, ref: "User", type: ObjectId },
		kind: { enum: WORKSHOP_REVIEW_KINDS, required: true, type: String },
		outcome: {
			default: null,
			enum: [...WORKSHOP_REVIEW_OUTCOMES, null],
			type: String,
		},
		/** What goes live when it passes, by `kind`; null for "as submitted". */
		proposal: { default: null, type: Mixed },
		proposedById: { default: null, ref: "User", type: ObjectId },
		revision: { default: 1, min: 1, required: true, type: Number },
		/** The submission or suggestion; the review's own id for `balance`. */
		subjectId: { required: true, type: ObjectId },
		/** Its name when the vote opened (for the list and the messages). */
		title: { default: "", maxlength: 200, type: String },
		votes: { default: [], type: [workshopReviewVoteSchema] },
	},
	{ collection: "workshop_reviews", minimize: false, timestamps: true }
);
workshopReviewSchema.index(
	{ subjectId: 1 },
	{ partialFilterExpression: { status: "open" }, unique: true }
);
workshopReviewSchema.index({ status: 1, openedAt: -1 });

export const WorkshopReviewModel = defineModel(
	"WorkshopReview",
	workshopReviewSchema
);
export type WorkshopReview = InferSchemaType<typeof workshopReviewSchema>;

const workshopReviewSettingsSchema = new Schema(
	{
		...staffVoteRuleFields,
		key: { default: WORKSHOP_REVIEW_SETTINGS_KEY, type: String, unique: true },
	},
	{ collection: "workshop_review_settings", timestamps: true }
);

export const WorkshopReviewSettingsModel = defineModel(
	"WorkshopReviewSettings",
	workshopReviewSettingsSchema
);

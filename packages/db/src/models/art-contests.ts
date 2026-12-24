// Art contests (#404): the contests staff set up, one entry per player in
// each, and one vote per player in each. The phase is never stored: it
// follows from the dates (contestPhase, @hype/contracts/art-contests).
import { CONTEST_LIMITS, CONTEST_TYPES } from "@hype/contracts/art-contests";
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const artContestSchema = new Schema(
	{
		/** When staff confirmed the winner and its art was put to use. */
		confirmedAt: { default: null, type: Date },
		confirmedById: { default: null, ref: "User", type: ObjectId },
		createdById: { ref: "User", required: true, type: ObjectId },
		description: {
			maxlength: CONTEST_LIMITS.description,
			required: true,
			type: String,
		},
		/** The shop item made from the winner, for an avatar frame. */
		itemId: { default: null, ref: "StoreItem", type: ObjectId },
		submissionsStartAt: { required: true, type: Date },
		title: { maxlength: CONTEST_LIMITS.title, required: true, type: String },
		type: { enum: CONTEST_TYPES, required: true, type: String },
		votingEndsAt: { required: true, type: Date },
		/** Submissions close at this moment too. */
		votingStartsAt: { required: true, type: Date },
		/** The confirmed winner; null before. */
		winnerEntryId: { default: null, ref: "ArtContestEntry", type: ObjectId },
	},
	{ collection: "art_contests", timestamps: true }
);
// The list, newest first.
artContestSchema.index({ votingEndsAt: -1, _id: -1 });

export const ArtContestModel = defineModel("ArtContest", artContestSchema);
export type ArtContest = InferSchemaType<typeof artContestSchema>;

const artContestEntrySchema = new Schema(
	{
		contestId: { ref: "ArtContest", required: true, type: ObjectId },
		height: { required: true, type: Number },
		/** Set when staff took the entry out; its player can read why. */
		removedAt: { default: null, type: Date },
		removedById: { default: null, ref: "User", type: ObjectId },
		removedReason: { default: "", type: String },
		/** When this picture was sent in: the earlier one wins a tie. */
		submittedAt: { required: true, type: Date },
		title: {
			maxlength: CONTEST_LIMITS.entryTitle,
			required: true,
			type: String,
		},
		/** The player's own upload (services/media), by its id. */
		uploadId: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
		width: { required: true, type: Number },
	},
	{ collection: "art_contest_entries", timestamps: true }
);
// One entry per player per contest.
artContestEntrySchema.index({ contestId: 1, userId: 1 }, { unique: true });
// Whether a picture is still shown in a contest, when it is to be removed.
artContestEntrySchema.index({ uploadId: 1 });

export const ArtContestEntryModel = defineModel(
	"ArtContestEntry",
	artContestEntrySchema
);
export type ArtContestEntry = InferSchemaType<typeof artContestEntrySchema>;

const artContestVoteSchema = new Schema(
	{
		contestId: { ref: "ArtContest", required: true, type: ObjectId },
		entryId: { ref: "ArtContestEntry", required: true, type: ObjectId },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "art_contest_votes", timestamps: true }
);
// One vote per player per contest.
artContestVoteSchema.index({ contestId: 1, userId: 1 }, { unique: true });
// The count per entry, and the votes of a removed one.
artContestVoteSchema.index({ contestId: 1, entryId: 1 });

export const ArtContestVoteModel = defineModel(
	"ArtContestVote",
	artContestVoteSchema
);
export type ArtContestVote = InferSchemaType<typeof artContestVoteSchema>;

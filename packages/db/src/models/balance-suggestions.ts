// Balance Workshop (titantf/titan#1706): weapon changes players suggest, and
// the votes on them. The version an accepted one became is in ./balance.
import {
	BALANCE_REASON_MAX,
	BALANCE_SUGGESTION_STATUSES,
} from "@hype/contracts/balance/suggestions";
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const attribute = new Schema(
	{
		name: { required: true, type: String },
		value: { required: true, type: String },
	},
	{ _id: false }
);

/* -------------------------------------------------------------------------- */
/* BalanceSuggestion - one weapon with other attributes, open to votes.        */
/* -------------------------------------------------------------------------- */
const balanceSuggestionSchema = new Schema(
	{
		/** What staff put in the list instead of `after`. */
		accepted: { default: undefined, type: [attribute] },
		after: { default: [], type: [attribute] },
		before: { default: [], type: [attribute] },
		closesAt: { required: true, type: Date },
		createdAt: { default: Date.now, required: true, type: Date },
		decidedAt: { default: null, type: Date },
		decidedBy: { default: null, ref: "User", type: ObjectId },
		downvotes: { default: 0, min: 0, type: Number },
		/** What the creator's last edit replaced. */
		edited: {
			default: null,
			type: new Schema(
				{
					after: { default: [], type: [attribute] },
					at: { required: true, type: Date },
					before: { default: [], type: [attribute] },
					reason: { default: "", type: String },
				},
				{ _id: false }
			),
		},
		list: { required: true, type: String },
		note: { default: "", maxlength: BALANCE_REASON_MAX, type: String },
		/** What it changes, while it is open or waits for staff; gone after. */
		openKey: { type: String },
		reason: { default: "", maxlength: BALANCE_REASON_MAX, type: String },
		status: {
			default: "open",
			enum: BALANCE_SUGGESTION_STATUSES,
			required: true,
			type: String,
		},
		upvotes: { default: 0, min: 0, type: Number },
		userId: { ref: "User", required: true, type: ObjectId },
		version: { default: null, type: Number },
		weaponId: { required: true, type: String },
	},
	{ collection: "balance_suggestions", versionKey: false }
);
// The same change is suggested once at a time.
balanceSuggestionSchema.index(
	{ list: 1, openKey: 1 },
	{ partialFilterExpression: { openKey: { $gt: "" } }, unique: true }
);
balanceSuggestionSchema.index({ list: 1, status: 1, _id: -1 });
balanceSuggestionSchema.index({ list: 1, status: 1, upvotes: -1, _id: -1 });
// Votes that are over (the job), and the count of a staff queue.
balanceSuggestionSchema.index({ status: 1, closesAt: 1 });
balanceSuggestionSchema.index({ userId: 1, status: 1 });

export const BalanceSuggestionModel = defineModel(
	"BalanceSuggestion",
	balanceSuggestionSchema
);
export type BalanceSuggestionRow = InferSchemaType<
	typeof balanceSuggestionSchema
>;

/* -------------------------------------------------------------------------- */
/* BalanceVote - one per player and suggestion; no row is no vote.             */
/* -------------------------------------------------------------------------- */
const balanceVoteSchema = new Schema(
	{
		createdAt: { default: Date.now, required: true, type: Date },
		suggestionId: { ref: "BalanceSuggestion", required: true, type: ObjectId },
		/** true: for it. */
		up: { required: true, type: Boolean },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "balance_votes", versionKey: false }
);
balanceVoteSchema.index({ suggestionId: 1, userId: 1 }, { unique: true });
balanceVoteSchema.index({ userId: 1 });

export const BalanceVoteModel = defineModel("BalanceVote", balanceVoteSchema);
export type BalanceVoteRow = InferSchemaType<typeof balanceVoteSchema>;

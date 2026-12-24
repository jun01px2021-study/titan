// Work package: admin. Ban reviews (new, no legacy table).
//
// - BanReview: one staff vote on a ban. Opened for long website bans, ban
//   appeals and requests to lift someone else's ban (apps/server/src/services/
//   admin/ban-reviews.ts), with the shared vote fields (../lib/staff-vote.ts).
//   The vote covers the bans issued up to `openedAt`. At most one open case
//   per player (partial unique index).
// - BanReviewSettings: the one settings row root edits. Defaults and limits
//   live in `@hype/contracts/ban-reviews`.
import {
	BAN_REVIEW_CHOICES,
	BAN_REVIEW_KINDS,
	BAN_REVIEW_OUTCOMES,
} from "@hype/contracts/ban-reviews";
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";
import {
	castVoteFields,
	staffVoteFields,
	staffVoteRuleFields,
} from "../lib/staff-vote";

const { ObjectId } = Schema.Types;

/** The one settings row (`key`). */
export const BAN_REVIEW_SETTINGS_KEY = "ban-reviews";

const banReviewVoteSchema = new Schema(
	{
		...castVoteFields,
		choice: { enum: BAN_REVIEW_CHOICES, required: true, type: String },
		/** With `lift`: the voter called the ban false (#221). */
		falseBan: { default: null, type: Boolean },
	},
	{ _id: false }
);

const banReviewSchema = new Schema(
	{
		...staffVoteFields,
		/** The ban the case is about (latest active row when it opened). */
		banId: { default: null, ref: "Ban", type: ObjectId },
		banExpiresAt: { default: null, type: Date },
		bannedById: { default: null, ref: "User", type: ObjectId },
		banPermanent: { default: false, type: Boolean },
		banReason: { default: "", maxlength: 500, type: String },
		/** Lifted as a false ban: the issuer got a strike (#221). Null unless lifted. */
		falseBan: { default: null, type: Boolean },
		kind: { enum: BAN_REVIEW_KINDS, required: true, type: String },
		outcome: {
			default: null,
			enum: [...BAN_REVIEW_OUTCOMES, null],
			type: String,
		},
		/** The player's name when the case opened (for messages). */
		playerName: { default: "", maxlength: 200, type: String },
		/** Staff member who asked for an unban; null for bans and appeals. */
		requestedById: { default: null, ref: "User", type: ObjectId },
		requestReason: { default: null, maxlength: 4000, type: String },
		steamId: { default: null, type: String },
		/** Number of the ban appeal (BanAppeal), when the player appealed. */
		ticketNumber: { default: null, type: Number },
		userId: { ref: "User", required: true, type: ObjectId },
		votes: { default: [], type: [banReviewVoteSchema] },
	},
	{ collection: "ban_reviews", timestamps: true }
);
banReviewSchema.index(
	{ userId: 1 },
	{ partialFilterExpression: { status: "open" }, unique: true }
);
banReviewSchema.index({ status: 1, openedAt: -1 });
banReviewSchema.index({ ticketNumber: 1 }, { sparse: true });

export const BanReviewModel = defineModel("BanReview", banReviewSchema);
export type BanReview = InferSchemaType<typeof banReviewSchema>;

const banReviewSettingsSchema = new Schema(
	{
		...staffVoteRuleFields,
		key: { default: BAN_REVIEW_SETTINGS_KEY, type: String, unique: true },
		reviewMinDays: { min: 1, required: true, type: Number },
	},
	{ collection: "ban_review_settings", timestamps: true }
);

export const BanReviewSettingsModel = defineModel(
	"BanReviewSettings",
	banReviewSettingsSchema
);

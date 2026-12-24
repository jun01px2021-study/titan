// Sponsored quests (titantf/titan#174): a daily contract a sponsor pays for.
//
// `SponsoredQuest` owns the money: the sponsor pays the whole pool up front
// into `escrowCents`, and credits only leave it through a guarded write in the
// transaction that pays a player or gives the rest back. At every moment
//   poolCents = paidCents + refundedCents + escrowCents
// The `Quest` row players get is only there from the moment staff approve it.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { Mixed, ObjectId } = Schema.Types;

/** Lifecycle (packages/contracts SPONSORED_QUEST_STATUSES). */
export const SPONSORED_QUEST_DB_STATUSES = [
	"pending",
	"live",
	"ended",
	"cancelled",
	"rejected",
	"taken_down",
] as const;

const DB_KINDS = ["server", "creator"] as const;

const sponsoredQuestSchema = new Schema(
	{
		/** Set when it stopped being offered (end, cancel, reject, take down). */
		closedAt: { type: Date },
		/** Paid players (= SponsoredQuestPayout rows). */
		completions: { default: 0, min: 0, type: Number },
		description: { required: true, type: String },
		durationDays: { required: true, type: Number },
		endsAt: { type: Date },
		/** Credits not paid out and not given back yet. */
		escrowCents: { min: 0, required: true, type: Number },
		goal: { min: 1, required: true, type: Number },
		kind: { enum: DB_KINDS, required: true, type: String },
		/** The objective in the site's own words. */
		objective: { default: "", type: String },
		paidCents: { default: 0, min: 0, type: Number },
		poolCents: { min: 0, required: true, type: Number },
		publishedAt: { type: Date },
		/** The daily contract made from it on approval. */
		questId: { ref: "Quest", type: ObjectId },
		refundedCents: { default: 0, min: 0, type: Number },
		review: {
			reason: { default: "", type: String },
			reviewedAt: { type: Date },
			reviewerId: { ref: "User", type: ObjectId },
			reviewerName: { default: "", type: String },
		},
		/** Bumped by every write that uses a place, so two at once conflict. */
		rev: { default: 0, type: Number },
		rewardCents: { min: 1, required: true, type: Number },
		/** The sponsored server players see as the sponsor (kind "server"). */
		serverId: { ref: "GameServer", type: ObjectId },
		serverName: { default: "", type: String },
		/** Set once nothing is held any more (terminal). */
		settledAt: { type: Date },
		slots: { min: 1, required: true, type: Number },
		status: {
			enum: SPONSORED_QUEST_DB_STATUSES,
			required: true,
			type: String,
		},
		steamId: { required: true, type: String },
		/** What the sponsor picked in the form (`dailyTaskSchema`). */
		task: { required: true, type: Mixed },
		/** The player who pays, and the name players see for kind "creator". */
		userId: { ref: "User", required: true, type: ObjectId },
		userName: { required: true, type: String },
	},
	{ collection: "sponsored_quests", timestamps: true }
);
sponsoredQuestSchema.index({ status: 1, createdAt: -1 });
sponsoredQuestSchema.index({ userId: 1, createdAt: -1 });

export const SponsoredQuestModel = defineModel(
	"SponsoredQuest",
	sponsoredQuestSchema
);
export type SponsoredQuest = InferSchemaType<typeof sponsoredQuestSchema>;

/* One row per paid player. The unique indexes make a second payment for the   */
/* same copy, or to the same player, impossible.                               */
const sponsoredQuestPayoutSchema = new Schema(
	{
		cents: { min: 1, required: true, type: Number },
		paidAt: { required: true, type: Date },
		playerQuestId: { ref: "PlayerQuest", required: true, type: ObjectId },
		sponsoredQuestId: {
			ref: "SponsoredQuest",
			required: true,
			type: ObjectId,
		},
		sponsorId: { ref: "User", required: true, type: ObjectId },
		steamId: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "sponsored_quest_payouts", versionKey: false }
);
sponsoredQuestPayoutSchema.index({ playerQuestId: 1 }, { unique: true });
sponsoredQuestPayoutSchema.index(
	{ sponsoredQuestId: 1, userId: 1 },
	{ unique: true }
);
sponsoredQuestPayoutSchema.index({ userId: 1, sponsorId: 1, paidAt: -1 });

export const SponsoredQuestPayoutModel = defineModel(
	"SponsoredQuestPayout",
	sponsoredQuestPayoutSchema
);
export type SponsoredQuestPayout = InferSchemaType<
	typeof sponsoredQuestPayoutSchema
>;

/* One row per sponsor, written first by every proposal: two at once run one   */
/* after the other, so the open and daily limits hold.                         */
const questSponsorSchema = new Schema(
	{
		rev: { default: 0, type: Number },
		userId: { ref: "User", required: true, type: ObjectId, unique: true },
	},
	{ collection: "quest_sponsors", timestamps: true }
);

export const QuestSponsorModel = defineModel(
	"QuestSponsor",
	questSponsorSchema
);
export type QuestSponsor = InferSchemaType<typeof questSponsorSchema>;

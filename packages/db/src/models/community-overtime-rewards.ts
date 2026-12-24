// CommunityOvertimeReward: what a player gets for one Overtime stage of a
// community challenge week (#1970). One row per player and stage, written
// before it is paid, so a retry or a second run never pays it twice.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";
import {
	COMMUNITY_REWARD_SKIPS,
	COMMUNITY_REWARD_STATUSES,
} from "./community-rewards";

const { ObjectId } = Schema.Types;

const overtimeChestSchema = new Schema(
	{
		count: { min: 1, required: true, type: Number },
		tier: { required: true, type: String },
	},
	{ _id: false }
);

const communityOvertimeRewardSchema = new Schema(
	{
		chests: { default: [], type: [overtimeChestSchema] },
		paidAt: { default: null, type: Date },
		/** The player's own Overtime points when the row was written. */
		points: { min: 1, required: true, type: Number },
		skip: { enum: COMMUNITY_REWARD_SKIPS, type: String },
		/** From 1. */
		stage: { min: 1, required: true, type: Number },
		status: { enum: COMMUNITY_REWARD_STATUSES, required: true, type: String },
		steamId: { required: true, type: String },
		/** Missing for a helper without an account ("deleted"). */
		userId: { ref: "User", type: ObjectId },
		weekId: {
			ref: "CommunityChallengeWeek",
			required: true,
			type: ObjectId,
		},
	},
	{ collection: "community_overtime_rewards", timestamps: true }
);
communityOvertimeRewardSchema.index(
	{ weekId: 1, steamId: 1, stage: 1 },
	{ unique: true }
);
communityOvertimeRewardSchema.index({ weekId: 1, status: 1, stage: 1 });

export const CommunityOvertimeRewardModel = defineModel(
	"CommunityOvertimeReward",
	communityOvertimeRewardSchema
);
export type CommunityOvertimeRewardDoc = InferSchemaType<
	typeof communityOvertimeRewardSchema
>;

// CommunityChallenge and CommunityChallengeWeek: the pool of community goals,
// and the week each one runs, with its Overtime (#1970).
import { COMMUNITY_GOAL_SOURCES } from "@hype/contracts/community-goals";
import { type InferSchemaType, Schema } from "mongoose";

import { legacyField, legacyPlugin } from "../lib/legacy";
import { defineModel } from "../lib/model";

const { ObjectId, Mixed } = Schema.Types;

/* -------------------------------------------------------------------------- */
/* challenge_community → CommunityChallenge (pool of weekly definitions)       */
/* -------------------------------------------------------------------------- */
const communityChallengeSchema = new Schema(
	{
		...legacyField, // challenge_id
		/** The boost its goal unlocks (`CommunityBonus`, #335); null = none. */
		bonus: { default: null, type: Mixed },
		disabled: { default: false, type: Boolean }, // challenge_disabled
		/** The goal staff fixed for it (#1284); null = by last week's players. */
		fixedGoal: { default: null, type: Number },
		name: { required: true, trim: true, type: String }, // challenge_name
		/** challenge_points: its goal while no past week tells a better one. */
		points: { min: 1, required: true, type: Number },
		pointsCache: { default: 0, type: Number }, // challenge_points_cache
		/** Percent of the players who help, set by staff; null = measured. */
		sharePercent: { default: null, type: Number },
	},
	{ collection: "community_challenges", timestamps: true }
);
communityChallengeSchema.plugin(legacyPlugin);
communityChallengeSchema.index({ disabled: 1 });

export const CommunityChallengeModel = defineModel(
	"CommunityChallenge",
	communityChallengeSchema
);
export type CommunityChallenge = InferSchemaType<
	typeof communityChallengeSchema
>;

/* -------------------------------------------------------------------------- */
/* challenge_community_inventory → CommunityChallengeWeek                       */
/* -------------------------------------------------------------------------- */
export const COMMUNITY_WEEK_STATUSES = ["active", "completed"] as const;

const communityOvertimeSchema = new Schema(
	{
		/** When the last stages were given out, after the week's end. */
		closedAt: { default: null, type: Date },
		/** The week's progress that Overtime counts from. */
		from: { min: 0, required: true, type: Number },
		/** Stages reached so far; goes up once per stage. */
		reached: { default: 0, min: 0, type: Number },
		/** `CommunityOvertimeStage[]` as they were when Overtime started. */
		stages: { required: true, type: Mixed },
		startedAt: { required: true, type: Date },
	},
	{ _id: false }
);

const communityChallengeWeekSchema = new Schema(
	{
		...legacyField, // id (= week + 1)
		/** Its contract's bonus; the met goal starts it as an event (#335). */
		bonus: { default: null, type: Mixed },
		challengeId: {
			ref: "CommunityChallenge",
			required: true,
			type: ObjectId,
		}, // challenge_id
		completedAt: { default: null, type: Date }, // challenge_completed
		expiresAt: { required: true, type: Date }, // challenge_expire (next Wednesday 00:00)
		/** Goal snapshot taken when the week started. */
		goal: { min: 1, required: true, type: Number }, // challenge_points_cache
		/** What the goal was made of (`CommunityGoalNumbers`, #1284). */
		goalNumbers: { default: null, type: Mixed },
		/** Where the goal comes from; null for the weeks before #1284. */
		goalSource: {
			default: null,
			enum: [...COMMUNITY_GOAL_SOURCES, null],
			type: String,
		},
		/** Overtime, once the goal was met before the week's end (#1970). */
		overtime: { default: null, type: communityOvertimeSchema },
		/** Its Overtime stages, set when the week starts; null: the usual ones. */
		overtimeStages: { default: null, type: Mixed },
		/** When the final places were fixed for the payout by place (#1406). */
		placesFixedAt: { default: null, type: Date },
		progress: { default: 0, min: 0, type: Number }, // challenge_progress (written by game servers)
		/** Rolled once when the week starts (#148); missing on older weeks: x1. */
		rewardMultiplier: { default: 1, min: 1, type: Number },
		/** Pays by place when it ends (#1406); false for the weeks before that. */
		rewardsByPlace: { default: false, type: Boolean },
		/** When its payout by place was done, or its goal was missed. */
		settledAt: { default: null, type: Date },
		startedAt: { default: Date.now, type: Date }, // challenge_started
		status: {
			default: "active",
			enum: COMMUNITY_WEEK_STATUSES,
			type: String,
		}, // challenge_status 0/1
		/** Display week number (legacy id − 1). Unique → the refresh job is idempotent. */
		week: { required: true, type: Number, unique: true },
	},
	{ collection: "community_challenge_weeks", timestamps: true }
);
communityChallengeWeekSchema.plugin(legacyPlugin);
communityChallengeWeekSchema.index({ expiresAt: -1 });
communityChallengeWeekSchema.index({ status: 1, expiresAt: -1 });

export const CommunityChallengeWeekModel = defineModel(
	"CommunityChallengeWeek",
	communityChallengeWeekSchema
);
export type CommunityChallengeWeek = InferSchemaType<
	typeof communityChallengeWeekSchema
>;

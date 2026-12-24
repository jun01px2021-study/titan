// Work package: challenges
//
// What each player added to a community week
// (challenge_community_progress → CommunityChallengeContribution).
import { type InferSchemaType, Schema } from "mongoose";

import { legacyField, legacyPlugin } from "../lib/legacy";
import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const communityChallengeContributionSchema = new Schema(
	{
		...legacyField, // (no legacy PK)
		/**
		 * `points` when Overtime started (#1970): the points above it were earned
		 * in Overtime. Null for a player who first helped after that.
		 */
		overtimeBase: { default: null, min: 0, type: Number },
		/** Points contributed (legacy `points`, added by the game per participant). */
		points: { default: 0, min: 0, type: Number },
		/** Set when the week's completion reward was delivered to this participant. */
		rewardedAt: { default: null, type: Date },
		steamId: { required: true, type: String }, // steamid (Steam3 → SteamID64)
		userId: { ref: "User", type: ObjectId },
		weekId: {
			ref: "CommunityChallengeWeek",
			required: true,
			type: ObjectId,
		}, // challenge_uid
	},
	{ collection: "community_challenge_contributions", timestamps: true }
);
communityChallengeContributionSchema.plugin(legacyPlugin);
communityChallengeContributionSchema.index(
	{ weekId: 1, steamId: 1 },
	{ unique: true }
);
communityChallengeContributionSchema.index({ weekId: 1, points: -1, _id: 1 });

export const CommunityChallengeContributionModel = defineModel(
	"CommunityChallengeContribution",
	communityChallengeContributionSchema
);
export type CommunityChallengeContribution = InferSchemaType<
	typeof communityChallengeContributionSchema
>;

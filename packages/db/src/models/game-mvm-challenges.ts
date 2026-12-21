// Game domain models: MvM mission challenges (#934 Machine Attacks, #950 30
// Waves), owned by the presentation-gamemodes game domain.
//
// - `GameMvmChallenge`: one row per player and challenge (the profile
//   checklist): how often it was completed and when first / last.
// - `GameMvmChallengeHourly`: challenge rewards per player and UTC hour (the
//   hourly XP cap of `mvm.challenge.complete`).
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const gameMvmChallengeSchema = new Schema(
	{
		challenge: { required: true, type: String },
		count: { default: 0, min: 0, type: Number },
		firstAt: { required: true, type: Date },
		lastAt: { required: true, type: Date },
		/** Map the last completion was on (any version of the mission's map). */
		map: { default: "", type: String },
		mission: { required: true, type: String },
		pack: { required: true, type: String },
		steamId: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "game_mvm_challenges", timestamps: true }
);
gameMvmChallengeSchema.index(
	{ challenge: 1, mission: 1, pack: 1, steamId: 1 },
	{ unique: true }
);
gameMvmChallengeSchema.index({ steamId: 1, pack: 1 });

export const GameMvmChallengeModel = defineModel(
	"GameMvmChallenge",
	gameMvmChallengeSchema
);
export type GameMvmChallenge = InferSchemaType<typeof gameMvmChallengeSchema>;

const gameMvmChallengeHourlySchema = new Schema(
	{
		/** UTC hour `YYYY-MM-DDTHH` of `receivedAt`. */
		hour: { required: true, type: String },
		rewards: { default: 0, min: 0, type: Number },
		steamId: { required: true, type: String },
	},
	{ collection: "game_mvm_challenge_hourly", timestamps: true }
);
gameMvmChallengeHourlySchema.index({ hour: 1, steamId: 1 }, { unique: true });
// Rows are only needed for the current hour's cap.
gameMvmChallengeHourlySchema.index(
	{ createdAt: 1 },
	{ expireAfterSeconds: 86_400 }
);

export const GameMvmChallengeHourlyModel = defineModel(
	"GameMvmChallengeHourly",
	gameMvmChallengeHourlySchema
);
export type GameMvmChallengeHourly = InferSchemaType<
	typeof gameMvmChallengeHourlySchema
>;

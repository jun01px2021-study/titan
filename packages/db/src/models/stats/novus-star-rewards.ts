// NovusStarReward: new (#1980). The stars of MvM missions a player was rewarded
// for, one row per player, mission and star, so none is ever paid twice. The
// reward for 5 stars on every mission of a map is the row without a mission.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../../lib/model";
import { ordered } from "./mvm-schemas";

const novusStarRewardSchema = new Schema(
	{
		/** Rarity of the chest it gave. */
		chest: { required: true, type: String },
		/** The map's plain name, lower case. */
		map: { required: true, type: String },
		/** The mission's id on the site; "" for the whole map. */
		mission: { default: "", type: String },
		paidAt: { required: true, type: Date },
		/** The run it was reached with. */
		sessionId: { ref: "NovusSession", type: Schema.Types.ObjectId },
		star: { max: 5, min: 2, required: true, type: Number },
		steamId: { required: true, type: String },
	},
	{ collection: "novus_star_rewards", versionKey: false }
);
novusStarRewardSchema.index(
	ordered(["steamId", 1], ["map", 1], ["mission", 1], ["star", 1]),
	{ unique: true }
);

export const NovusStarRewardModel = defineModel(
	"NovusStarReward",
	novusStarRewardSchema
);
export type NovusStarReward = InferSchemaType<typeof novusStarRewardSchema>;

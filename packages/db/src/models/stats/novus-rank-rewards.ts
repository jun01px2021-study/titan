// NovusRankReward: new (#1980). What the best places of an MvM board got at the
// end of a week, one row per player, board and week, so none is paid twice.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../../lib/model";
import { ordered } from "./mvm-schemas";

const novusRankRewardSchema = new Schema(
	{
		/** Mission id, team size, x1000 and upgrade list. */
		board: { required: true, type: String },
		/** Rarity of the chest it gave. */
		chest: String,
		paidAt: { required: true, type: Date },
		place: { min: 1, required: true, type: Number },
		/** Players on the board that week. */
		players: { required: true, type: Number },
		/** The run of the place. */
		sessionId: { ref: "NovusSession", type: Schema.Types.ObjectId },
		steamId: { required: true, type: String },
		/** Key of its Monday, "2026-12-28". */
		week: { required: true, type: String },
		/** The XP it gave, boosts included. */
		xp: { required: true, type: Number },
	},
	{ collection: "novus_rank_rewards", versionKey: false }
);
novusRankRewardSchema.index(
	ordered(["week", 1], ["board", 1], ["steamId", 1]),
	{ unique: true }
);

export const NovusRankRewardModel = defineModel(
	"NovusRankReward",
	novusRankRewardSchema
);
export type NovusRankReward = InferSchemaType<typeof novusRankRewardSchema>;

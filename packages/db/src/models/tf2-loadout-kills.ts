// What a player did with a Strange item of their TF2 loadouts: kills (#1886),
// what its Strange Parts count, such as robots, and what a Sapper, a watch or a
// hat counts by itself (#1911). One document per player and item, whatever
// class or loadout it is worn in. The item is a look on Titan's servers and no item, so the count is its own and
// has nothing to do with Strange Titan items (`strange.kills` of a copy, #316).
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const tf2LoadoutKillsSchema = new Schema(
	{
		/** By TF2's number of what is counted: 39 Robots Destroyed, 24 Buildings Sapped. */
		counts: { default: undefined, of: Number, type: Map },
		/** The item's number as the game has it: an Australium's is its twin's. */
		defindex: { min: 0, required: true, type: Number },
		kills: { default: 0, min: 0, required: true, type: Number },
		userId: { ref: "User", required: true, type: Schema.Types.ObjectId },
	},
	{ collection: "tf2_loadout_kills", timestamps: true }
);
tf2LoadoutKillsSchema.index({ userId: 1, defindex: 1 }, { unique: true });

export const Tf2LoadoutKillsModel = defineModel(
	"Tf2LoadoutKills",
	tf2LoadoutKillsSchema
);
export type Tf2LoadoutKills = InferSchemaType<typeof tf2LoadoutKillsSchema>;

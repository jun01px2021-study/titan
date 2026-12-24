// What a player did with a Strange weapon of their TF2 loadouts: kills (#1886)
// and what its Strange Parts count, such as robots (#1911). One document per
// player and weapon, whatever class or loadout it is worn in. The
// weapon is a look on Titan's servers and no item, so the count is its own and
// has nothing to do with Strange Titan items (`strange.kills` of a copy, #316).
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const tf2LoadoutKillsSchema = new Schema(
	{
		/** Per Strange Part, by TF2's number of what it counts: 39 is Robots Destroyed. */
		counts: { default: undefined, of: Number, type: Map },
		/** The weapon's item number as the game has it: an Australium's is its twin's. */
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

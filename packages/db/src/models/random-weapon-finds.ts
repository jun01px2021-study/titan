// How far a player is with finding weapons with random stats (#1838): when
// their last block of active play was rolled, and how many they found that day.
// One row per player, written in the transaction of the roll, so a retried
// report can never roll or count twice.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const randomWeaponFindSchema = new Schema(
	{
		/** When the last block was rolled. */
		blockAt: { required: true, type: Date },
		/** UTC day `found` counts ("2026-12-24"). */
		day: { required: true, type: String },
		/** Weapons found that day. */
		found: { default: 0, min: 0, required: true, type: Number },
		userId: {
			ref: "User",
			required: true,
			type: Schema.Types.ObjectId,
			unique: true,
		},
	},
	{ collection: "random_weapon_finds", timestamps: true, versionKey: false }
);
export type RandomWeaponFind = InferSchemaType<typeof randomWeaponFindSchema>;
export const RandomWeaponFindModel = defineModel(
	"RandomWeaponFind",
	randomWeaponFindSchema
);

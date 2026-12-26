// What the random slots of a TF2 loadout gave a player at their last spawn
// (#2285), for the loadout page. One document per player and class: `slug` is
// the loadout they wore, so another preset's loadout does not show it. The game
// server writes it after a spawn and nothing in the game reads it, so it has no
// rev watch, unlike `tf2_active_loadouts`.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const nowSchema = new Schema(
	{
		australium: Boolean,
		/** The item's number in the site's item picker. */
		defindex: { min: 0, required: true, type: Number },
		/** Which cosmetic or taunt slot; none for a weapon. */
		place: Number,
		slot: { required: true, type: String },
	},
	{ _id: false }
);

const tf2RandomWornSchema = new Schema(
	{
		class: { required: true, type: String },
		now: { default: [], type: [nowSchema] },
		slug: { required: true, type: String },
		userId: { ref: "User", required: true, type: Schema.Types.ObjectId },
	},
	{ collection: "tf2_random_worn", timestamps: true }
);
tf2RandomWornSchema.index({ userId: 1, class: 1 }, { unique: true });

export const Tf2RandomWornModel = defineModel(
	"Tf2RandomWorn",
	tf2RandomWornSchema
);
export type Tf2RandomWorn = InferSchemaType<typeof tf2RandomWornSchema>;

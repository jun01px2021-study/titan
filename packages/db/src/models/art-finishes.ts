// Finished art piece jigsaws (#301), one row per player and artwork. The first
// time pays XP, and the count is what makes a second press of the finish
// button do nothing (apps/server services/inventory/art-progress.ts).
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const artFinishSchema = new Schema(
	{
		/** The id of the artwork (@hype/contracts/art-pieces). */
		artwork: { required: true, type: String },
		/** The inventory row the last finish made: a repeated press names it. */
		lastCopyId: { type: ObjectId },
		/** How many times the player finished it. */
		times: { default: 0, min: 0, required: true, type: Number },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "art_finishes", timestamps: true }
);
artFinishSchema.index({ userId: 1, artwork: 1 }, { unique: true });

export const ArtFinishModel = defineModel("ArtFinish", artFinishSchema);
export type ArtFinish = InferSchemaType<typeof artFinishSchema>;

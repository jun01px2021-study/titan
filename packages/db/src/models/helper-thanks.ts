// A newcomer says that a player helped them (#178). One row per pair of
// players, whoever thanked whom: a second thanks and a thanks back are both
// stopped by the unique `pair`.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const helperThanksSchema = new Schema(
	{
		createdAt: { default: Date.now, required: true, type: Date },
		helperId: { ref: "User", required: true, type: ObjectId },
		newcomerId: { ref: "User", required: true, type: ObjectId },
		/** Both user ids, the lower one first: "a:b". */
		pair: { required: true, type: String },
	},
	{ collection: "helper_thanks", versionKey: false }
);
helperThanksSchema.index({ pair: 1 }, { unique: true });
// The count and the staff list, and whom a newcomer thanked.
helperThanksSchema.index({ helperId: 1, createdAt: -1 });
helperThanksSchema.index({ newcomerId: 1, createdAt: -1 });

export const HelperThanksModel = defineModel(
	"HelperThanks",
	helperThanksSchema
);
export type HelperThanks = InferSchemaType<typeof helperThanksSchema>;

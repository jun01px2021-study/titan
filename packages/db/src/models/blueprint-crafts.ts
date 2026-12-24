// What players crafted with Blueprints (#1658), one row per craft, for "Your
// last crafts". Who had which copy before and after is in the item history.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const blueprintCraftSchema = new Schema(
	{
		/** The recipe (apps/server services/blueprints/recipes.ts). */
		blueprintId: { required: true, type: String },
		/** The definition of every item that went in, one entry per copy. */
		destroyed: { default: [], type: [{ ref: "StoreItem", type: ObjectId }] },
		/** Credits (cents) it cost; absent on a recipe without a fee. */
		fee: { min: 0, type: Number },
		/** The definition of what came out. */
		itemId: { ref: "StoreItem", required: true, type: ObjectId },
		/** The roll of a trade-up (#342): `roll` in [0, 1) over `size` equal results. */
		pool: {
			default: undefined,
			type: new Schema({ roll: Number, size: Number }, { _id: false }),
		},
		quantity: { default: 1, min: 1, required: true, type: Number },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "blueprint_crafts", timestamps: true }
);
// A player's last crafts.
blueprintCraftSchema.index({ userId: 1, _id: -1 });

export const BlueprintCraftModel = defineModel(
	"BlueprintCraft",
	blueprintCraftSchema
);
export type BlueprintCraft = InferSchemaType<typeof blueprintCraftSchema>;

// Which saved TF2 loadout a player wears on Titan's servers, one per class
// (#1726). A row only points at the player's own creation: the items stay
// there and never become Titan items. No row means their own Steam items.
import { TF_CLASSES } from "@hype/contracts/tf2-creations/common";
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const tf2ActiveLoadoutSchema = new Schema(
	{
		class: { enum: TF_CLASSES, required: true, type: String },
		creationId: { ref: "Tf2Creation", required: true, type: ObjectId },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "tf2_active_loadouts", timestamps: true }
);
// One active loadout per class.
tf2ActiveLoadoutSchema.index({ userId: 1, class: 1 }, { unique: true });
// A changed or deleted loadout finds its row.
tf2ActiveLoadoutSchema.index({ creationId: 1 });

export const Tf2ActiveLoadoutModel = defineModel(
	"Tf2ActiveLoadout",
	tf2ActiveLoadoutSchema
);
export type Tf2ActiveLoadout = InferSchemaType<typeof tf2ActiveLoadoutSchema>;

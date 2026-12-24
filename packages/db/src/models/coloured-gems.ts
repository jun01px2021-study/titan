// Coloured gems (#184): what a player earned of one colour on one UTC day, for
// the daily limit. The balances are on the profile and every change is a
// ledger row (lib/wallet `applyColouredGems`).
import { GEM_COLOURS } from "@hype/contracts/coloured-gem-rules";
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const colouredGemDaySchema = new Schema(
	{
		colour: { enum: GEM_COLOURS, required: true, type: String },
		/** UTC day, YYYY-MM-DD, on the server's own clock. */
		day: { required: true, type: String },
		earned: { default: 0, min: 0, type: Number },
		/**
		 * What was paid, as "source:id", so one thing never pays twice. Only a
		 * payment adds one, so the daily limit bounds the list.
		 */
		paidFor: { default: () => [], type: [String] },
		userId: { ref: "User", required: true, type: Schema.Types.ObjectId },
	},
	{ collection: "coloured_gem_days", versionKey: false }
);
colouredGemDaySchema.index({ userId: 1, colour: 1, day: 1 }, { unique: true });

export const ColouredGemDayModel = defineModel(
	"ColouredGemDay",
	colouredGemDaySchema
);
export type ColouredGemDay = InferSchemaType<typeof colouredGemDaySchema>;

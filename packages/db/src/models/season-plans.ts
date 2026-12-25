// What staff set for a season ahead of time (#534). A season keeps no row until
// staff change something, and a season that has not started has no `Season`
// document, so its settings wait here. The name goes into the season when it
// opens, the goal amounts into its community goal when that is made.
import { SEASON_BOSSES } from "@hype/contracts/season-plans";
import { Schema } from "mongoose";

import { defineModel } from "../lib/model";

const amount = { min: 1, required: true, type: Number } as const;

const seasonPlanSchema = new Schema(
	{
		/** The boss of the season on Orange maps. */
		boss: { default: "any", enum: SEASON_BOSSES, required: true, type: String },
		/** Null: the goal is made from the season before. */
		goals: {
			default: null,
			type: new Schema(
				{ healing: amount, kills: amount, rounds: amount },
				{ _id: false }
			),
		},
		/** Null: "Season N". */
		name: { default: null, type: String },
		number: { min: 1, required: true, type: Number },
	},
	{ collection: "season_plans", timestamps: true }
);
seasonPlanSchema.index({ number: 1 }, { unique: true });

export const SeasonPlanModel = defineModel("SeasonPlan", seasonPlanSchema);

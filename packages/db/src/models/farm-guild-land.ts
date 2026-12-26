// Guild land (`@hype/contracts/farm-guild-land-rules`,
// apps/server/src/services/farm/guild-land.ts).
//
//   farm_guild_plots   - one row per plot a guild owns. The number and the
//                        guild are both unique: one guild on a plot, one plot
//                        for a guild. A plot with no row, or whose
//                        `paidUntil` has passed, is free to buy.
//   farm_guild_shares  - the drips one player poured into one crop, unique on
//                        the crop's `runId` and the player. `ripeAt` is set
//                        once the crop is ripe: the share can be collected.
//
// Every write to a plot is conditional on its version `v`, inside a
// transaction.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const farmGuildPlotSchema = new Schema(
	{
		boughtAt: { required: true, type: Date },
		/** The crop that stands on it; null before the first one. */
		crop: {
			default: null,
			type: new Schema(
				{
					cropId: { required: true, type: String },
					plantedAt: { required: true, type: Date },
					ripeAt: { default: null, type: Date },
					runId: { required: true, type: Schema.Types.ObjectId },
					water: { default: 0, type: Number },
				},
				{ _id: false }
			),
		},
		guildId: { required: true, type: Schema.Types.ObjectId },
		/** Crops that got ripe on it since the guild bought it. */
		harvests: { default: 0, type: Number },
		number: { required: true, type: Number },
		/** The upkeep is paid up to here. */
		paidUntil: { required: true, type: Date },
		/** The `paidUntil` the officers were last reminded of. */
		remindedFor: { default: null, type: Date },
		v: { default: 0, type: Number },
	},
	{ collection: "farm_guild_plots", versionKey: false }
);
farmGuildPlotSchema.index({ number: 1 }, { unique: true });
farmGuildPlotSchema.index({ guildId: 1 }, { unique: true });
farmGuildPlotSchema.index({ paidUntil: 1 });

export const FarmGuildPlotModel = defineModel(
	"FarmGuildPlot",
	farmGuildPlotSchema
);
export type FarmGuildPlotRow = InferSchemaType<typeof farmGuildPlotSchema>;

const farmGuildShareSchema = new Schema(
	{
		/** True once the whole share is paid. */
		collected: { default: false, type: Boolean },
		cropId: { required: true, type: String },
		drips: { default: 0, type: Number },
		guildId: { required: true, type: Schema.Types.ObjectId },
		paidCents: { default: 0, type: Number },
		paidXp: { default: 0, type: Number },
		ripeAt: { default: null, type: Date },
		runId: { required: true, type: Schema.Types.ObjectId },
		userId: { required: true, type: Schema.Types.ObjectId },
	},
	{ collection: "farm_guild_shares", versionKey: false }
);
farmGuildShareSchema.index({ runId: 1, userId: 1 }, { unique: true });
farmGuildShareSchema.index({ userId: 1, collected: 1, ripeAt: 1 });

export const FarmGuildShareModel = defineModel(
	"FarmGuildShare",
	farmGuildShareSchema
);
export type FarmGuildShareRow = InferSchemaType<typeof farmGuildShareSchema>;

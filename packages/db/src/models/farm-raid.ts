// Robot raids on guild land (`@hype/contracts/farm-raid-rules`,
// apps/server/src/services/farm/raids.ts).
//
//   farm_raids           - one row per UTC day and row of plots. `waves` is the
//                          sum of its defenders' best runs; `heldAt` is set
//                          when they reach the goal, `settledAt` once the day
//                          is over and the crops of a lost row are damaged.
//   farm_raid_defenders  - a player's best run in the one raid they defend on
//                          a day, unique on the player and the day.
//                          `rewardAt` says their reward can be collected.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const farmRaidSchema = new Schema(
	{
		/** Runs count until here. */
		closesAt: { required: true, type: Date },
		day: { required: true, type: Number },
		goal: { required: true, type: Number },
		/** The guilds with land on the row when the day began. */
		guildIds: { required: true, type: [ObjectId] },
		heldAt: { default: null, type: Date },
		row: { required: true, type: Number },
		settledAt: { default: null, type: Date },
		waves: { default: 0, type: Number },
		/** The UTC week of the day (its Monday). */
		week: { required: true, type: String },
	},
	{ collection: "farm_raids", versionKey: false }
);
farmRaidSchema.index({ day: 1, row: 1 }, { unique: true });
farmRaidSchema.index({ settledAt: 1, closesAt: 1 });

export const FarmRaidModel = defineModel("FarmRaid", farmRaidSchema);
export type FarmRaidRow = InferSchemaType<typeof farmRaidSchema>;

const farmRaidDefenderSchema = new Schema(
	{
		day: { required: true, type: Number },
		/** The guild the player defended for. */
		guildId: { required: true, type: ObjectId },
		/** Credits (cents) of the reward paid so far. */
		paidCents: { default: 0, type: Number },
		raidId: { ref: "FarmRaid", required: true, type: ObjectId },
		/** True once the whole reward is paid. */
		rewarded: { default: false, type: Boolean },
		/** When the row held; null before that and after a lost raid. */
		rewardAt: { default: null, type: Date },
		row: { required: true, type: Number },
		/** True once the seeds of the reward are in the bag. */
		seedsPaid: { default: false, type: Boolean },
		userId: { required: true, type: ObjectId },
		waves: { default: 0, type: Number },
		/** The UTC week of the raid. */
		week: { required: true, type: String },
	},
	{ collection: "farm_raid_defenders", versionKey: false }
);
farmRaidDefenderSchema.index({ userId: 1, day: 1 }, { unique: true });
farmRaidDefenderSchema.index({ raidId: 1 });
farmRaidDefenderSchema.index({ week: 1, guildId: 1, waves: 1 });
farmRaidDefenderSchema.index({ userId: 1, rewarded: 1, rewardAt: 1 });

export const FarmRaidDefenderModel = defineModel(
	"FarmRaidDefender",
	farmRaidDefenderSchema
);
export type FarmRaidDefenderRow = InferSchemaType<
	typeof farmRaidDefenderSchema
>;

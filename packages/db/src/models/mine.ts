// Australium Mine (`@hype/contracts/mine-rules`, apps/server/src/services/mine).
//
// One mine per player. Ore is a whole number of grains (10 to one ore). Every
// write matches the version `v` that was read and raises it, inside a
// transaction, so two tabs can never both use the same time or the same ore.
// Each smelting leaves one MineSmelt row, which its ledger line points at.
import { Schema } from "mongoose";

import { defineModel } from "../lib/model";

const level = { default: 0, type: Number } as const;

const mineSchema = new Schema(
	{
		/** Bars smelted on `barDay` (UTC). */
		barDay: { default: "", type: String },
		bars: { default: 0, type: Number },
		/** Grains dug in this vein; the rock shows it. */
		dug: { default: 0, type: Number },
		/** The helpers' work is in `grains` up to here. */
		dugAt: { required: true, type: Date },
		/** Ore held, in grains. */
		grains: { default: 0, type: Number },
		/** Hits have used up the time to here, ten a second. */
		hitsAt: { required: true, type: Date },
		/** Helper levels, by id. */
		levels: {
			dispenser: level,
			miniSentry: level,
			payload: level,
			pickaxe: level,
			sentryGun: level,
			teleporter: level,
		},
		userId: { required: true, type: Schema.Types.ObjectId },
		/** Version: every write matches and raises it. */
		v: { default: 0, type: Number },
		/** New veins blasted open. */
		vein: { default: 0, type: Number },
	},
	{ collection: "mines", timestamps: true, versionKey: false }
);
mineSchema.index({ userId: 1 }, { unique: true });

const mineSmeltSchema = new Schema(
	{
		bars: { required: true, type: Number },
		creditsCents: { required: true, type: Number },
		day: { required: true, type: String },
		/** Bars of that day before these: a bar of a day is smelted once. */
		from: { required: true, type: Number },
		grains: { required: true, type: Number },
		userId: { required: true, type: Schema.Types.ObjectId },
	},
	{ collection: "mine_smelts", timestamps: true, versionKey: false }
);
mineSmeltSchema.index({ userId: 1, day: 1, from: 1 }, { unique: true });

export const MineModel = defineModel("Mine", mineSchema);
export const MineSmeltModel = defineModel("MineSmelt", mineSmeltSchema);

// Farm defence (Titan Farm): runs the server issued, and each player's best
// per daily challenge and of all time.
//
// A run is issued by `start` and closed once by `finish`, which plays the
// orders again through the shared engine (`@hype/contracts/farm-defence-engine`);
// only that replay's result is stored.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

/**
 * FarmDefenceRun: one run from `start` to `finish`. `status` moves once, from
 * `open` to `done` (replayed and counted) or `rejected` (the replay refused the
 * orders); the conditional update on `open` is the exactly-once guard.
 */
const farmDefenceRunSchema = new Schema(
	{
		/** The number of the daily challenge or the raid's day, null on a free
		 * run. */
		day: { default: null, type: Number },
		destroyed: { type: Number },
		finishedAt: { type: Date },
		/** The guild a raid run is fought for. */
		guildId: { ref: "Guild", type: ObjectId },
		mode: { enum: ["daily", "free", "raid"], required: true, type: String },
		raidId: { ref: "FarmRaid", type: ObjectId },
		/** Why the replay refused the orders (`bad-order`, `too-long`, ...). */
		rejectedFor: { type: String },
		seed: { required: true, type: Number },
		startedAt: { default: Date.now, immutable: true, type: Date },
		status: {
			default: "open",
			enum: ["open", "done", "rejected"],
			type: String,
		},
		userId: { ref: "User", required: true, type: ObjectId },
		waves: { type: Number },
	},
	{ collection: "farm_defence_runs", versionKey: false }
);
farmDefenceRunSchema.index({ userId: 1, startedAt: -1 });

export const FarmDefenceRunModel = defineModel(
	"FarmDefenceRun",
	farmDefenceRunSchema
);
export type FarmDefenceRun = InferSchemaType<typeof farmDefenceRunSchema>;

/**
 * FarmDefenceBest: a player's best run on one board. `day` is the daily
 * challenge's number, or 0 for the all-time board (challenges count from 1).
 * Unique on (userId, day). A day's row also says which goals of that day are
 * paid: every goal its `waves` reach.
 */
const farmDefenceBestSchema = new Schema(
	{
		day: { required: true, type: Number },
		destroyed: { default: 0, type: Number },
		/** When this result was reached (ties rank the earlier run first). */
		reachedAt: { required: true, type: Date },
		runId: { ref: "FarmDefenceRun", required: true, type: ObjectId },
		userId: { ref: "User", required: true, type: ObjectId },
		waves: { required: true, type: Number },
	},
	{ collection: "farm_defence_bests", versionKey: false }
);
farmDefenceBestSchema.index({ userId: 1, day: 1 }, { unique: true });
farmDefenceBestSchema.index({
	day: 1,
	waves: -1,
	destroyed: -1,
	reachedAt: 1,
});

export const FarmDefenceBestModel = defineModel(
	"FarmDefenceBest",
	farmDefenceBestSchema
);
export type FarmDefenceBest = InferSchemaType<typeof farmDefenceBestSchema>;

// Smissmas Sleigh Run: runs the server issued, and each player's best per
// day's route and per December.
//
// A run is issued by `start` and closed once by `finish`, which flies the
// moves again through the shared engine (`@hype/contracts/sleigh-replay`);
// only that replay's result is stored.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

/**
 * SleighRun: one run from `start` to `finish`. `status` moves once, from
 * `open` to `done` (replayed and counted) or `rejected` (the replay refused the
 * moves); the conditional update on `open` is the exactly-once guard.
 */
const sleighRunSchema = new Schema(
	{
		combo: { type: Number },
		/** The day whose route it is, null on a free run. */
		day: { default: null, type: Number },
		delivered: { type: Number },
		/** The sleigh reached the tree. */
		finished: { type: Boolean },
		finishedAt: { type: Date },
		mode: { enum: ["daily", "free"], required: true, type: String },
		perfect: { type: Number },
		/** Why the replay refused the moves (`bad-move`, `too-long`, ...). */
		rejectedFor: { type: String },
		score: { type: Number },
		seed: { required: true, type: Number },
		startedAt: { default: Date.now, immutable: true, type: Date },
		status: {
			default: "open",
			enum: ["open", "done", "rejected"],
			type: String,
		},
		userId: { ref: "User", required: true, type: ObjectId },
		/** The December it was started in, and counts for. */
		year: { required: true, type: Number },
	},
	{ collection: "sleigh_runs", versionKey: false }
);
sleighRunSchema.index({ userId: 1, startedAt: -1 });

export const SleighRunModel = defineModel("SleighRun", sleighRunSchema);
export type SleighRun = InferSchemaType<typeof sleighRunSchema>;

/**
 * SleighBest: a player's best run on one board of one December. `day` is the
 * day whose route it is (days since 1970), or 0 for the board of the whole
 * December. Unique on (userId, year, day). Rows stay: earlier years can still
 * be read, and their winner is that year's champion.
 */
const sleighBestSchema = new Schema(
	{
		day: { required: true, type: Number },
		delivered: { default: 0, type: Number },
		perfect: { default: 0, type: Number },
		/** When this result was reached (ties rank the earlier run first). */
		reachedAt: { required: true, type: Date },
		runId: { ref: "SleighRun", required: true, type: ObjectId },
		score: { required: true, type: Number },
		userId: { ref: "User", required: true, type: ObjectId },
		year: { required: true, type: Number },
	},
	{ collection: "sleigh_bests", versionKey: false }
);
sleighBestSchema.index({ userId: 1, year: 1, day: 1 }, { unique: true });
sleighBestSchema.index({ year: 1, day: 1, score: -1, reachedAt: 1 });

export const SleighBestModel = defineModel("SleighBest", sleighBestSchema);
export type SleighBest = InferSchemaType<typeof sleighBestSchema>;

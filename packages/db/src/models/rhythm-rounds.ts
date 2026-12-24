// The rounds of Hold the Beat (#210), one row for each. The server makes the
// notes and its clock starts with `createdAt`; the key presses come once, at
// the end. The rules are in @hype/contracts/rhythm-rules.
//
// An open round holds the coins of its player. It ends once: played, lost
// because no result came until `closesAt`, or given back with the weekly
// Lucky Coins reset. Notes and presses stay, so staff can look at every round.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

export const RHYTHM_ROUND_STATUSES = ["open", "settled", "refunded"] as const;
export const RHYTHM_ROUND_OUTCOMES = ["played", "timeout", "returned"] as const;

const count = { default: 0, min: 0, required: true, type: Number } as const;

const rhythmRoundSchema = new Schema(
	{
		bpm: { min: 1, required: true, type: Number },
		/** No paying round was left that day, so there was no profit. */
		capped: { default: false, required: true, type: Boolean },
		/** No result is taken after this. */
		closesAt: { required: true, type: Date },
		/** Lucky Coins the player put in. */
		coins: { min: 1, required: true, type: Number },
		createdAt: { required: true, type: Date },
		extra: count,
		good: count,
		missed: count,
		/** Each `time in ms * 4 + lane`, by time. */
		notes: { required: true, type: [Number] },
		outcome: { enum: RHYTHM_ROUND_OUTCOMES, type: String },
		payout: count,
		perfect: count,
		/** Every key press of the player, written like the notes. */
		presses: { default: [], type: [Number] },
		/** It paid more than the stake. */
		profit: { default: false, required: true, type: Boolean },
		/** In thousandths. */
		score: { default: 0, max: 1000, min: 0, required: true, type: Number },
		settledAt: { type: Date },
		/** Most hits lie within so many ms of the player's usual offset. */
		spread: { min: 0, type: Number },
		status: {
			default: "open",
			enum: RHYTHM_ROUND_STATUSES,
			required: true,
			type: String,
		},
		/** Timing no person can hold. */
		tooExact: { default: false, required: true, type: Boolean },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "rhythm_rounds", versionKey: false }
);
// One round at a time for a player, also with two tabs or a double request.
rhythmRoundSchema.index(
	{ userId: 1 },
	{ partialFilterExpression: { status: "open" }, unique: true }
);
// The history of a player, and the paying rounds of the day.
rhythmRoundSchema.index({ userId: 1, createdAt: -1, _id: -1 });
rhythmRoundSchema.index({ tooExact: 1, createdAt: -1, _id: -1 });
// The job looks for open rounds that are due.
rhythmRoundSchema.index({ status: 1, closesAt: 1 });

export type RhythmRound = InferSchemaType<typeof rhythmRoundSchema>;
export const RhythmRoundModel = defineModel("RhythmRound", rhythmRoundSchema);

// The Old Pond (`@hype/contracts/fishing-rules`, apps/server/src/services/fishing).
//
// One row per player: the line in the water, the basket and the catch book.
// Every write matches the version `v` that was read and raises it, inside a
// transaction, so two tabs can never land the same bite or sell the same catch
// twice. Each sale leaves one FishingSale row, which its ledger line points at.
import { Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

/** What the server rolled as the line went in. Secret until its time. */
const lineSchema = new Schema({
	_id: { required: true, type: ObjectId },
	/** When the float goes under. */
	biteAt: { required: true, type: Date },
	calm: { default: false, type: Boolean },
	catchId: { required: true, type: String },
	grams: { required: true, type: Number },
	/** How hard it fights, 1 to 5, and the seed of its runs. */
	pull: { required: true, type: Number },
	seed: { required: true, type: Number },
	/** When the strike hooked it; null while the float is out. */
	struckAt: { default: null, type: Date },
});

/** A landed catch. It keeps the id of its line: one line, one catch. */
const itemFields = {
	_id: { required: true, type: ObjectId },
	catchId: { required: true, type: String },
	cents: { required: true, type: Number },
	grams: { required: true, type: Number },
} as const;

const recordSchema = new Schema(
	{
		best: { required: true, type: Number },
		catchId: { required: true, type: String },
		count: { required: true, type: Number },
		firstAt: { required: true, type: Date },
	},
	{ _id: false }
);

const fishingSchema = new Schema(
	{
		basket: { default: [], type: [new Schema(itemFields)] },
		book: { default: [], type: [recordSchema] },
		line: { default: null, type: lineSchema },
		userId: { ref: "User", required: true, type: ObjectId },
		/** Version: every write matches and raises it. */
		v: { default: 0, type: Number },
	},
	{ collection: "fishing_anglers", timestamps: true, versionKey: false }
);
fishingSchema.index({ userId: 1 }, { unique: true });

const fishingSaleSchema = new Schema(
	{
		creditsCents: { required: true, type: Number },
		items: { required: true, type: [new Schema(itemFields)] },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "fishing_sales", timestamps: true, versionKey: false }
);
fishingSaleSchema.index({ userId: 1, createdAt: -1 });

/**
 * FishingBest: a player's heaviest catch of one UTC week. A heavier one
 * replaces the row, a tie keeps the earlier one.
 */
const fishingBestSchema = new Schema(
	{
		catchId: { required: true, type: String },
		grams: { required: true, type: Number },
		reachedAt: { required: true, type: Date },
		userId: { ref: "User", required: true, type: ObjectId },
		/** Monday of the week, "2026-11-30". */
		week: { required: true, type: String },
	},
	{ collection: "fishing_bests", versionKey: false }
);
fishingBestSchema.index({ userId: 1, week: 1 }, { unique: true });
fishingBestSchema.index({ week: 1, grams: -1, reachedAt: 1 });

export const FishingModel = defineModel("Fishing", fishingSchema);
export const FishingSaleModel = defineModel("FishingSale", fishingSaleSchema);
export const FishingBestModel = defineModel("FishingBest", fishingBestSchema);

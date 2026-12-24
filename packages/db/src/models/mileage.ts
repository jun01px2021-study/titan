// Mileage (#326): loyalty points for days played, `@hype/contracts/mileage`.
// Its own balance and its own ledger, apart from the wallet: no transfer, no
// trade and no purchase can touch it. Only apps/server/src/services/mileage
// writes here, always the balance and its entry in one transaction.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const mileageBalanceSchema = new Schema(
	{
		balance: { default: 0, min: 0, type: Number },
		createdAt: { default: Date.now, immutable: true, type: Date },
		/** Points earned in all; `earned - spent` is the balance. */
		earned: { default: 0, min: 0, type: Number },
		spent: { default: 0, min: 0, type: Number },
		steamId: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "mileage_balances", versionKey: false }
);
mileageBalanceSchema.index({ userId: 1 }, { unique: true });

export const MileageBalanceModel = defineModel(
	"MileageBalance",
	mileageBalanceSchema
);
export type MileageBalance = InferSchemaType<typeof mileageBalanceSchema>;

/** The ledger: rows are added, never changed. */
const mileageEntrySchema = new Schema(
	{
		balanceAfter: { min: 0, required: true, type: Number },
		createdAt: { default: Date.now, immutable: true, type: Date },
		/** The UTC day played, or of the anniversary ("2027-01-31"). */
		day: { type: String },
		/** Points: above zero earned, below zero spent. */
		delta: { required: true, type: Number },
		/** The look claimed, on a reward. */
		itemId: { type: String },
		/**
		 * `day:<UTC day>`, `anniversary:<year>` or `reward:<request id>`: unique
		 * per player, so a day, an anniversary and a claim each count once.
		 */
		key: { required: true, type: String },
		kind: {
			enum: ["day", "anniversary", "reward"],
			required: true,
			type: String,
		},
		steamId: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
		/** Years with Titan, on an anniversary. */
		years: { type: Number },
	},
	{ collection: "mileage_entries", versionKey: false }
);
mileageEntrySchema.index({ userId: 1, key: 1 }, { unique: true });
mileageEntrySchema.index({ userId: 1, _id: -1 });

export const MileageEntryModel = defineModel(
	"MileageEntry",
	mileageEntrySchema
);
export type MileageEntry = InferSchemaType<typeof mileageEntrySchema>;

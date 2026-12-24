// Work package: commerce. Creator codes (#538): a player names a creator, and
// the creator gets a part of what that player buys in the shop. Limits and
// shapes: @hype/contracts/creator-codes.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

/* -------------------------------------------------------------------------- */
/* CreatorCode: one code of one creator, made by staff.                        */
/* -------------------------------------------------------------------------- */
const creatorCodeSchema = new Schema(
	{
		/** As staff typed it. */
		code: { required: true, type: String },
		/** `code` in lower case: players may type it in any letter case. */
		codeKey: { required: true, type: String, unique: true },
		/** Set: switched off, so nothing counts and nothing is paid. */
		disabledAt: { default: null, type: Date },
		/** The last payout. Written first in it, so two never run at once. */
		lastPaidAt: { default: null, type: Date },
		/** The most credits (cents) it pays in a month (UTC). */
		monthMaxCents: { min: 1, required: true, type: Number },
		/** The creator's part of a sale, in percent. */
		percent: { min: 1, required: true, type: Number },
		/** The creator. One code each. */
		userId: { ref: "User", required: true, type: ObjectId, unique: true },
	},
	{ collection: "creator_codes", timestamps: true }
);

export const CreatorCodeModel = defineModel("CreatorCode", creatorCodeSchema);
export type CreatorCode = InferSchemaType<typeof creatorCodeSchema>;

/* -------------------------------------------------------------------------- */
/* CreatorCodeSupport: whose code a player's purchases count for. One each.    */
/* -------------------------------------------------------------------------- */
const creatorCodeSupportSchema = new Schema(
	{
		codeId: { index: true, ref: "CreatorCode", required: true, type: ObjectId },
		userId: { ref: "User", required: true, type: ObjectId, unique: true },
	},
	{ collection: "creator_code_supports", timestamps: true }
);

export const CreatorCodeSupportModel = defineModel(
	"CreatorCodeSupport",
	creatorCodeSupportSchema
);
export type CreatorCodeSupport = InferSchemaType<
	typeof creatorCodeSupportSchema
>;

/* -------------------------------------------------------------------------- */
/* CreatorCodeSale: one purchase that counted for a creator. Written with the  */
/* purchase, paid by the daily job. Unique by purchase, so it counts once.     */
/* -------------------------------------------------------------------------- */
const creatorCodeSaleSchema = new Schema(
	{
		/** What the player paid, in credits (cents). Gems at the sell rate. */
		baseCents: { min: 1, required: true, type: Number },
		buyerId: { ref: "User", required: true, type: ObjectId },
		codeId: { ref: "CreatorCode", required: true, type: ObjectId },
		createdAt: { default: Date.now, type: Date },
		/** The creator's part, at the percent of that moment. */
		creditCents: { min: 1, required: true, type: Number },
		paidAt: { default: null, type: Date },
		/** Below `creditCents` when the month limit was reached. */
		paidCents: { default: 0, min: 0, type: Number },
		percent: { min: 1, required: true, type: Number },
		purchaseId: {
			ref: "ShopPurchase",
			required: true,
			type: ObjectId,
			unique: true,
		},
		status: { default: "waiting", enum: ["waiting", "paid"], type: String },
		/** The creator. */
		userId: { index: true, ref: "User", required: true, type: ObjectId },
	},
	{ collection: "creator_code_sales", versionKey: false }
);
// The payout: the oldest sales of a code that wait for it.
creatorCodeSaleSchema.index(
	{ codeId: 1, createdAt: 1 },
	{ partialFilterExpression: { status: "waiting" } }
);
// What a code paid since the start of the month, and in all.
creatorCodeSaleSchema.index({ codeId: 1, paidAt: 1 });
creatorCodeSaleSchema.index({ buyerId: 1 });

export const CreatorCodeSaleModel = defineModel(
	"CreatorCodeSale",
	creatorCodeSaleSchema
);
export type CreatorCodeSale = InferSchemaType<typeof creatorCodeSaleSchema>;

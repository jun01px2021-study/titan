// A gem withdrawal the trade bot delivers: kept on the ExchangeOrder itself
// (./commerce), so the order's status and the Steam offer can never disagree.
import { Schema } from "mongoose";

const { ObjectId } = Schema.Types;

export const EXCHANGE_PAYOUT_STATES = [
	"approved", // staff said yes; the bot may take it
	"sending", // the bot is making the Steam offer
	"sent", // the offer exists and is recorded here
	"done", // the player has the metal
	"returned", // not delivered; gems and stock went back
	"review", // unclear or not possible: staff decide by hand
] as const;
export type ExchangePayoutState = (typeof EXCHANGE_PAYOUT_STATES)[number];

/** A gem withdrawal the trade bot delivers. Absent = delivered by hand. */
export const exchangePayoutSchema = new Schema(
	{
		/** The offer was confirmed and the player can see it. */
		activeAt: { type: Date },
		approvedAt: { required: true, type: Date },
		approvedById: { ref: "User", required: true, type: ObjectId },
		/** The metal the bot put in the offer. */
		assetIds: { default: undefined, type: [String] },
		claimedAt: { type: Date },
		/** Offers for this order that are not the recorded one. */
		offerIds: { default: undefined, type: [String] },
		/** Why it was returned or needs staff. */
		reason: { type: String },
		sentAt: { type: Date },
		state: { enum: EXCHANGE_PAYOUT_STATES, required: true, type: String },
		/** Staff looked at the bot's offers on Steam before they closed the order. */
		steamCheckedAt: { type: Date },
		steamCheckedById: { ref: "User", type: ObjectId },
		/** Next in line, and Steam has not answered about the account since then. */
		steamWaitSince: { type: Date },
		/** The last time the bot asked for it and Steam did not answer. */
		steamWaitTriedAt: { type: Date },
		tradeId: { type: String },
		tradeOfferId: { type: String },
		/** Last ETradeStatus seen for the trade (3 = Complete). */
		tradeStatus: { type: Number },
	},
	{ _id: false }
);

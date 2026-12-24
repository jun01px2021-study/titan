// What an exchange order (./commerce ExchangeOrder) can be, and the TF2 items
// a gem withdrawal holds.
import { Schema } from "mongoose";

const { ObjectId } = Schema.Types;

/** Legacy `orders.status` (0..3). */
export const EXCHANGE_ORDER_STATUSES = [
	"awaiting_payment", // new: real-money (Polar) order not yet paid
	"awaiting_trade", // new: metal order (Buy Gems / Buy Credits) waiting for staff to confirm the Steam trade
	"pending", // 0
	"delivered", // 1
	"failed", // 2
	"refunded", // 3 (and anything else)
	"cancelled", // new: the player took back a gem withdrawal nobody had started on
] as const;
export type ExchangeOrderStatus = (typeof EXCHANGE_ORDER_STATUSES)[number];

/** Legacy `orders.type` values (+ new real-money TF2 item orders replacing PayPal). */
export const EXCHANGE_ORDER_TYPES = [
	"Buy Gems", // amount = gems credited
	"Sell Gems", // amount = gems sold (credited amount × 30 cents)
	"Withdraw Gems", // amount = refined metal in SCRAP (refined × 9)
	"Buy Credits", // amount = credits in CENTS (legacy dollars × 100)
	"Buy Keys", // new: amount = keys (paid via Polar, replaces paypal.me)
	"Buy Refined", // new: amount = refined metal (paid via Polar, replaces paypal.me)
] as const;
export type ExchangeOrderType = (typeof EXCHANGE_ORDER_TYPES)[number];

/** One TF2 item of a withdrawal: the exact copy that is held, and its price then. */
export const exchangeItemSchema = new Schema(
	{
		assetId: { required: true, type: String },
		/** TF2's own class of item ("weapon", "misc", "tool"), for the tile. */
		classes: { default: [], type: [String] },
		gems: { min: 0, required: true, type: Number },
		iconUrl: { default: "", type: String },
		/** The price list key the copy was sold as. */
		key: { required: true, type: String },
		/** Steam's name of the copy: the bot sends nothing when it differs. */
		marketName: { default: "", type: String },
		name: { required: true, type: String },
		quality: { default: 6, type: Number },
		scrap: { min: 0, required: true, type: Number },
	},
	{ _id: false }
);

/** Somebody looked up on Steam that the metal of a confirmed order is still ours. */
export const tradeLookupSchema = new Schema(
	{
		at: { required: true, type: Date },
		/** The admin who let the withdrawal go out with this note. */
		byId: { ref: "User", required: true, type: ObjectId },
		byName: { required: true, type: String },
		/** Who looked, and what Steam showed. */
		note: { required: true, type: String },
	},
	{ _id: false }
);

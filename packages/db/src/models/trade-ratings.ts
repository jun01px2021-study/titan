// Work package: market. Trade reputation (#1695, new, no legacy table).
//
// One row per rating: a side of a finished trade offer rates the other side,
// once per trade. `points` is what it is worth; it is in the score while
// `counted` is true, which holds for one rating per rater, rated player and
// `month` at a time (the newest). Staff removing one sets `removedAt`; no row
// is deleted. Limits and values live in
// `@hype/contracts/trade-reputation-limits`.
// Written only by apps/server/src/services/market/trade-ratings.ts.
import {
	TRADE_RATING,
	TRADE_RATING_VALUES,
} from "@hype/contracts/trade-reputation-limits";
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const tradeRatingSchema = new Schema(
	{
		comment: { default: "", maxlength: TRADE_RATING.maxComment, type: String },
		counted: { required: true, type: Boolean },
		createdAt: { required: true, type: Date },
		/** UTC month it was given in, "2026-12". */
		month: { required: true, type: String },
		/** Signed quarters of a full rating. */
		points: { required: true, type: Number },
		ratedId: { ref: "User", required: true, type: ObjectId },
		raterId: { ref: "User", required: true, type: ObjectId },
		removedAt: { default: null, type: Date },
		removedById: { default: null, ref: "User", type: ObjectId },
		removeReason: { default: null, maxlength: 500, type: String },
		tradeId: { ref: "TradeOffer", required: true, type: ObjectId },
		value: { enum: TRADE_RATING_VALUES, required: true, type: String },
	},
	{ collection: "trade_ratings" }
);
// Each side rates a trade once.
tradeRatingSchema.index({ tradeId: 1, raterId: 1 }, { unique: true });
// One rating per pair and month counts, under concurrent ratings too.
tradeRatingSchema.index(
	{ raterId: 1, ratedId: 1, month: 1 },
	{ partialFilterExpression: { counted: true }, unique: true }
);
// A player's ratings, newest first.
tradeRatingSchema.index({ ratedId: 1, createdAt: -1, _id: -1 });
// The score of a player, from the index alone.
tradeRatingSchema.index({ ratedId: 1, counted: 1, value: 1, points: 1 });

export const TradeRatingModel = defineModel("TradeRating", tradeRatingSchema);
export type TradeRatingDoc = InferSchemaType<typeof tradeRatingSchema>;

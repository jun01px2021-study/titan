// Quote of the day (titantf/titan#195): the list staff keep, and which quote
// each UTC day got.
import { DAILY_QUOTE_LIMITS } from "@hype/contracts/daily-quotes";
import { Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const texts = {
	speaker: {
		maxlength: DAILY_QUOTE_LIMITS.speaker,
		required: true,
		type: String,
	},
	text: { maxlength: DAILY_QUOTE_LIMITS.text, required: true, type: String },
};

const dailyQuoteSchema = new Schema(
	{
		...texts,
		/** Null for the quotes the list started with. */
		createdById: { default: null, ref: "User", type: ObjectId },
		/** Off: stays in the list, but no new day picks it. */
		enabled: { default: true, required: true, type: Boolean },
	},
	{ collection: "daily_quotes", timestamps: true }
);
dailyQuoteSchema.index({ speaker: 1, text: 1 }, { unique: true });

export const DailyQuoteModel = defineModel("DailyQuote", dailyQuoteSchema);

/**
 * One document per UTC day, so a day keeps one quote on every server. It holds
 * its own copy of the words: an edit does not change a day that has begun.
 */
const dailyQuotePickSchema = new Schema(
	{
		...texts,
		/** The UTC day, `YYYY-MM-DD`. */
		_id: { required: true, type: String },
		quoteId: { ref: "DailyQuote", required: true, type: ObjectId },
	},
	{ collection: "daily_quote_picks", timestamps: true }
);

export const DailyQuotePickModel = defineModel(
	"DailyQuotePick",
	dailyQuotePickSchema
);

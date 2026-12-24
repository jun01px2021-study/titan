// What ads and sponsors bring in (titantf/titan#953). Two records, neither
// with anything about a player:
//   - ad_days:    how often a sponsor's line was shown and opened, counted by
//                 us as it happens.
//   - ad_figures: one day of a network's own report, typed in by staff.
// Invoices of sponsored servers stay in startup_invoices.
import {
	AD_CURRENCIES,
	AD_FIGURE_LIMITS,
	AD_FIGURE_SOURCES,
} from "@hype/contracts/ad-earnings";
import { Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

/** One counter a UTC day, line and place. */
const adDaySchema = new Schema(
	{
		/** The UTC day, `YYYY-MM-DD`. */
		day: { required: true, type: String },
		lineId: { ref: "SponsorLine", required: true, type: ObjectId },
		opened: { default: 0, type: Number },
		/** "web", or the id of the game server that showed it. */
		place: { required: true, type: String },
		shown: { default: 0, type: Number },
		source: { enum: ["line", "message"], required: true, type: String },
	},
	{ collection: "ad_days", timestamps: true }
);
adDaySchema.index({ day: 1, lineId: 1, place: 1, source: 1 }, { unique: true });

export const AdDayModel = defineModel("AdDay", adDaySchema);

const known = { default: null, min: 0, type: Number };

/** One figure a UTC day, source, place and payer; null is "not known". */
const adFigureSchema = new Schema(
	{
		/** Money in the smallest unit of `currency`. */
		cents: known,
		currency: { enum: AD_CURRENCIES, required: true, type: String },
		/** The UTC day, `YYYY-MM-DD`. */
		day: { required: true, type: String },
		/** Who typed it in last. */
		enteredById: { ref: "User", required: true, type: ObjectId },
		opened: known,
		payer: {
			maxlength: AD_FIGURE_LIMITS.payer,
			required: true,
			trim: true,
			type: String,
		},
		/** `payer` in lower case, so one network has one figure a day. */
		payerKey: { required: true, type: String },
		/** "web", "launcher", "game" or a game server's id. */
		place: { required: true, type: String },
		shown: known,
		source: { enum: AD_FIGURE_SOURCES, required: true, type: String },
	},
	{ collection: "ad_figures", timestamps: true }
);
adFigureSchema.index(
	{ day: 1, payerKey: 1, place: 1, source: 1 },
	{ unique: true }
);

export const AdFigureModel = defineModel("AdFigure", adFigureSchema);

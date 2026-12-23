// Seasonal events (titantf/titan#144): Titan's big official events of the
// year, shown on /events/seasonal and written by staff in the admin panel.
// Whether one is current, upcoming or past follows from its dates and is
// never stored.
import {
	SEASONAL_EVENT_KINDS,
	SEASONAL_EVENT_LIMITS,
} from "@hype/contracts/seasonal-events";
import { Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const linkSchema = new Schema(
	{
		href: {
			maxlength: SEASONAL_EVENT_LIMITS.href,
			required: true,
			type: String,
		},
		label: {
			maxlength: SEASONAL_EVENT_LIMITS.label,
			required: true,
			type: String,
		},
	},
	{ _id: false }
);

const seasonalEventSchema = new Schema(
	{
		/** Picture behind the card: a site path, an https address or "". */
		banner: {
			default: "",
			maxlength: SEASONAL_EVENT_LIMITS.href,
			type: String,
		},
		/** Null for the events the site started with. */
		createdById: { default: null, ref: "User", type: ObjectId },
		/** The first moment after the event. */
		endsAt: { required: true, type: Date },
		kind: { enum: SEASONAL_EVENT_KINDS, required: true, type: String },
		links: { default: [], type: [linkSchema] },
		/** Drafts are shown to staff only. */
		published: { default: false, type: Boolean },
		rewards: { default: [], type: [String] },
		startsAt: { required: true, type: Date },
		summary: {
			maxlength: SEASONAL_EVENT_LIMITS.summary,
			required: true,
			trim: true,
			type: String,
		},
		title: {
			maxlength: SEASONAL_EVENT_LIMITS.title,
			required: true,
			trim: true,
			type: String,
		},
	},
	{ collection: "seasonal_events", timestamps: true }
);
seasonalEventSchema.index({ published: 1, startsAt: -1 });

export const SeasonalEventModel = defineModel(
	"SeasonalEvent",
	seasonalEventSchema
);

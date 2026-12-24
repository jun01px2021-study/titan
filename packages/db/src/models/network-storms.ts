// The network Overcharge Storms (#1973): every Storm that was planned or
// started by staff, which days are planned, and the settings. A Storm is
// stored once it is planned, so it never moves on its own afterwards
// (apps/server services/storms).
import { STORM_KINDS, STORM_LIMITS } from "@hype/contracts/overcharge-storm";
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const networkStormSchema = new Schema(
	{
		/** Staff started it; planned Storms are false. */
		byStaff: { default: false, type: Boolean },
		cancelledAt: { default: null, type: Date },
		/** UTC day it starts on, "YYYY-MM-DD". */
		day: { required: true, type: String },
		endsAt: { required: true, type: Date },
		kind: { default: "overcharge", enum: STORM_KINDS, type: String },
		/** When players were told that it comes (once). */
		noticedAt: { default: null, type: Date },
		startsAt: { required: true, type: Date },
		/** `ocs-20261225-1` or `staff-20261225-1`: site, servers and logs name it so. */
		stormId: { required: true, type: String },
	},
	{ collection: "network_storms", timestamps: true }
);
networkStormSchema.index({ stormId: 1 }, { unique: true });
networkStormSchema.index({ startsAt: 1 });
networkStormSchema.index({ day: 1 });

export const NetworkStormModel = defineModel(
	"NetworkStorm",
	networkStormSchema
);
export type NetworkStorm = InferSchemaType<typeof networkStormSchema>;

/** One row per planned UTC day: a day is planned once. */
const networkStormDaySchema = new Schema(
	{
		createdAt: { default: Date.now, type: Date },
		day: { required: true, type: String },
	},
	{ collection: "network_storm_days", versionKey: false }
);
networkStormDaySchema.index({ day: 1 }, { unique: true });
networkStormDaySchema.index(
	{ createdAt: 1 },
	{ expireAfterSeconds: 90 * 86_400 }
);

export const NetworkStormDayModel = defineModel(
	"NetworkStormDay",
	networkStormDaySchema
);

/** The one settings row. */
export const STORM_SETTINGS_KEY = "storms";

// No defaults: only what staff chose is stored, the rest is
// DEFAULT_STORM_SETTINGS (@hype/contracts/overcharge-storm).
const networkStormSettingsSchema = new Schema(
	{
		/** Raised by every change of the plan: two at once never both pass the gap check. */
		changes: { default: 0, type: Number },
		enabled: { type: Boolean },
		gapMinutes: { ...STORM_LIMITS.gapMinutes, type: Number },
		key: { required: true, type: String },
		minutes: { ...STORM_LIMITS.minutes, type: Number },
		perDay: { ...STORM_LIMITS.perDay, type: Number },
	},
	{ collection: "network_storm_settings", timestamps: true }
);
networkStormSettingsSchema.index({ key: 1 }, { unique: true });

export const NetworkStormSettingsModel = defineModel(
	"NetworkStormSettings",
	networkStormSettingsSchema
);

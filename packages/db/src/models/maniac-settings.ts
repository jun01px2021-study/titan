// The numbers behind the Maniac titles (#779): one row, changed by admins at
// /admin/progression/maniacs. Without a row the defaults apply
// (@hype/contracts/maniac). Every change is logged with its reason.
import {
	MANIAC_DEFAULTS,
	MANIAC_LIMITS,
	type ManiacNumber,
} from "@hype/contracts/maniac";
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

/** The one settings row. */
export const MANIAC_SETTINGS_KEY = "maniac";

const whole = (name: ManiacNumber) => ({
	default: MANIAC_DEFAULTS[name],
	max: MANIAC_LIMITS[name].max,
	min: MANIAC_LIMITS[name].min,
	type: Number,
});

const maniacSettingsSchema = new Schema(
	{
		enabled: { default: MANIAC_DEFAULTS.enabled, type: Boolean },
		graceDays: whole("graceDays"),
		key: { default: MANIAC_SETTINGS_KEY, type: String, unique: true },
		minHolders: whole("minHolders"),
		minMinutesPerDay: whole("minMinutesPerDay"),
		topPlayers: whole("topPlayers"),
		updatedBy: { default: null, ref: "User", type: ObjectId },
		windowDays: whole("windowDays"),
	},
	{ collection: "maniac_settings", timestamps: true }
);

export const ManiacSettingsModel = defineModel(
	"ManiacSettings",
	maniacSettingsSchema
);
export type ManiacSettingsRow = InferSchemaType<typeof maniacSettingsSchema>;

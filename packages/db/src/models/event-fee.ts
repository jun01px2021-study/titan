// Work package: events
//
// The gem fee of a new event (titantf/titan#396): one row, edited by an admin
// on /admin/events. No row yet: the default of @hype/contracts applies.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

export const EVENT_FEE_SETTINGS_KEY = "event_fee";

const eventFeeSettingsSchema = new Schema(
	{
		/** Gems a player pays for a new event; 0 = free. */
		gems: { min: 0, required: true, type: Number },
		key: { default: EVENT_FEE_SETTINGS_KEY, type: String, unique: true },
		updatedBy: { default: null, ref: "User", type: ObjectId },
	},
	{ collection: "event_fee_settings", timestamps: true }
);

export const EventFeeSettingsModel = defineModel(
	"EventFeeSettings",
	eventFeeSettingsSchema
);
export type EventFeeSettingsRow = InferSchemaType<
	typeof eventFeeSettingsSchema
>;

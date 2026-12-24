// The map theme presets of staff (titantf/titan#1857): an own mix of sky,
// light, colours, fog and weather with a name. Kept here and fetched by every
// game server, so one that is made on one server is there on all of them. No
// user ids are kept; who made, changed or deleted one is in the staff log.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../../lib/model";

const amount = { default: 0, max: 3, min: 0, type: Number };

const look = new Schema(
	{
		/** Colour files with a space between; "" = none. */
		colors: { default: "", type: String },
		fog: {
			color: { required: true, type: String },
			density: { required: true, type: Number },
			end: { required: true, type: Number },
			farColor: { required: true, type: String },
			start: { required: true, type: Number },
		},
		light: { required: true, type: Number },
		sky: { required: true, type: String },
		strength: { default: 100, type: Number },
		weather: {
			fireflies: amount,
			leaves: amount,
			lightning: amount,
			mist: amount,
			rain: amount,
			snow: amount,
			wind: amount,
		},
	},
	{ _id: false }
);

const serverThemePresetSchema = new Schema(
	{
		look: { required: true, type: look },
		/** Its name in `sm_theme`; it stays when the title changes. */
		name: { required: true, type: String },
		/**
		 * Another number after every change, which is how a server sees that its
		 * copy is old. It starts at the time the preset was made, so one that is
		 * deleted and made again never has a number of the old one.
		 */
		rev: { required: true, type: Number },
		title: { required: true, type: String },
		/** The title in small letters: no two presets with the same one. */
		titleKey: { required: true, type: String },
	},
	{ collection: "server_theme_presets", timestamps: true, versionKey: false }
);
serverThemePresetSchema.index({ name: 1 }, { unique: true });
serverThemePresetSchema.index({ titleKey: 1 }, { unique: true });

export const ServerThemePresetModel = defineModel(
	"ServerThemePreset",
	serverThemePresetSchema
);
export type ServerThemePresetDoc = InferSchemaType<
	typeof serverThemePresetSchema
>;

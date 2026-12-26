// The list of loadout presets of a player (#2024): their names, their order and
// what each does by itself. The picks stay in `store_loadout`, under the number
// of the preset, or of the layer of one class of it
// (@hype/contracts/loadout-presets). A player without a document has A to H.
import {
	LOADOUT_PRESETS,
	PRESET_CLASS_MAX,
	PRESET_ID_MAX,
	PRESET_MOMENTS,
	SHUFFLE_POOLS,
} from "@hype/contracts/loadout-presets";
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { Mixed, ObjectId } = Schema.Types;

const presetId = { max: PRESET_ID_MAX, min: 0, type: Number } as const;

const presetSchema = new Schema(
	{
		/** The classes (1 to 9) that take this preset by themselves. */
		classes: {
			default: [],
			type: [{ max: PRESET_CLASS_MAX, min: 1, type: Number }],
		},
		id: { ...presetId, required: true },
		/** The slots a shuffle leaves alone. */
		locks: { default: [], type: [Number] },
		/** null is the letter. */
		name: { default: null, type: String },
		/** Off: the picks of the classes are kept, but not used. */
		perClass: { default: false, type: Boolean },
		shuffle: {
			default: null,
			type: new Schema(
				{
					from: { enum: SHUFFLE_POOLS, required: true, type: String },
					when: { enum: PRESET_MOMENTS, required: true, type: String },
				},
				{ _id: false }
			),
		},
	},
	{ _id: false }
);

const loadoutPresetsSchema = new Schema(
	{
		/** The preset to go back to from one a class took by itself. */
		before: { ...presetId, default: null },
		/** The number of the next new preset: a number is never used again. */
		nextId: { default: LOADOUT_PRESETS, min: LOADOUT_PRESETS, type: Number },
		/** In the order they are shown. */
		presets: { default: [], type: [presetSchema] },
		/** When another preset is taken at random; null is never. */
		randomPreset: {
			default: null,
			enum: [...PRESET_MOMENTS, null],
			type: String,
		},
		steamId: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "loadout_presets", timestamps: true }
);
loadoutPresetsSchema.index({ userId: 1 }, { unique: true });
export const LoadoutPresetsModel = defineModel(
	"LoadoutPresets",
	loadoutPresetsSchema
);
export type LoadoutPresetsDoc = InferSchemaType<typeof loadoutPresetsSchema>;

/**
 * What a change of the presets replaced, so its player can take it back. Kept a
 * week; only apps/server/src/services/inventory/presets/undo.ts reads it.
 */
const loadoutUndoSchema = new Schema(
	{
		expiresAt: { required: true, type: Date },
		state: { required: true, type: Mixed },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "loadout_undo", timestamps: true }
);
loadoutUndoSchema.index({ userId: 1 });
loadoutUndoSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const LoadoutUndoModel = defineModel("LoadoutUndo", loadoutUndoSchema);
export type LoadoutUndo = InferSchemaType<typeof loadoutUndoSchema>;

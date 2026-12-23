// Work package: flair. The profile themes a Titan+ member designed (#1783):
// up to five, each with the saved design and the changes not saved yet. The
// worn one is copied to `Profile.flair.own` (./flair.ts), so a page that draws
// a player reads no row from here. Only
// apps/server/src/services/flair/own-theme writes it. Deleting the account
// removes the rows.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { Mixed, ObjectId } = Schema.Types;

const themeDesignSchema = new Schema(
	{
		createdAt: { default: Date.now, immutable: true, type: Date },
		/** A ThemeLook (`@hype/contracts/theme-look`) not saved yet, or null. */
		draft: { default: null, type: Mixed },
		/** The saved ThemeLook; null until the first save. */
		look: { default: null, type: Mixed },
		name: { required: true, type: String },
		/** Addresses of the pictures used since the last save, to clean up. */
		pictures: { default: [], type: [String] },
		savedAt: { default: null, type: Date },
		/** Place in the list, from 0. Unique per player, which caps the count. */
		slot: { min: 0, required: true, type: Number },
		updatedAt: { default: Date.now, type: Date },
		userId: { ref: "User", required: true, type: ObjectId },
		wornAt: { default: null, type: Date },
	},
	{ collection: "theme_designs", versionKey: false }
);
themeDesignSchema.index({ userId: 1, slot: 1 }, { unique: true });

export const ThemeDesignModel = defineModel("ThemeDesign", themeDesignSchema);
export type ThemeDesignRow = InferSchemaType<typeof themeDesignSchema>;

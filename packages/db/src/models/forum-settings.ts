// The forum's staff settings (#451), one row. Defaults live in
// `@hype/contracts/forum-archive` and apply until staff save it.
import { FORUM_ARCHIVE } from "@hype/contracts/forum-archive";
import { Schema } from "mongoose";

import { defineModel } from "../lib/model";

/** The one settings row. */
export const FORUM_SETTINGS_KEY = "forum";

const forumSettingsSchema = new Schema(
	{
		/** Days without a reply before a thread is archived; 0 is never. */
		archiveDays: {
			max: FORUM_ARCHIVE.maxDays,
			min: 0,
			required: true,
			type: Number,
		},
		key: { default: FORUM_SETTINGS_KEY, type: String, unique: true },
		updatedBy: { default: null, ref: "User", type: Schema.Types.ObjectId },
	},
	{ collection: "forum_settings", timestamps: true }
);

export const ForumSettingsModel = defineModel(
	"ForumSettings",
	forumSettingsSchema
);

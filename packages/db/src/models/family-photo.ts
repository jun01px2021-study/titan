// The Titan Family Photo (#385): one row per weekend, named by its first day,
// so a weekend is added once. Its six sessions are rows of `events` and each
// round of its map poll is a row of `votes`. One more row holds the server
// staff picked (apps/server services/events/family-photo).
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

export const FAMILY_PHOTO_SETTINGS_KEY = "family_photo";

const familyPhotoSettingsSchema = new Schema(
	{
		/** The admin who picked the server; the map polls are in their name. */
		hostId: { default: null, ref: "User", type: ObjectId },
		key: { default: FAMILY_PHOTO_SETTINGS_KEY, type: String, unique: true },
		serverId: { default: null, ref: "GameServer", type: ObjectId },
	},
	{ collection: "family_photo_settings", timestamps: true }
);

export const FamilyPhotoSettingsModel = defineModel(
	"FamilyPhotoSettings",
	familyPhotoSettingsSchema
);

const roundSchema = new Schema(
	{
		endsAt: { required: true, type: Date },
		/** In the order drawn, or in the order of the round before. */
		maps: { required: true, type: [String] },
		/** Votes per map, in the same order; empty until the round is over. */
		votes: { default: [], type: [Number] },
		voteId: { ref: "Vote", required: true, type: ObjectId },
	},
	{ _id: false }
);

const familyPhotoSchema = new Schema(
	{
		cancelledAt: { default: null, type: Date },
		/** The first day, "2027-12-24". */
		day: { required: true, type: String },
		eventIds: { default: [], type: [{ ref: "Event", type: ObjectId }] },
		/** The map that won the poll. */
		map: { default: null, type: String },
		rounds: { default: [], type: [roundSchema] },
		startAt: { required: true, type: Date },
	},
	{ collection: "family_photos", timestamps: true }
);
familyPhotoSchema.index({ day: 1 }, { unique: true });
// The job reads the ones still to come.
familyPhotoSchema.index({ startAt: -1 });

export const FamilyPhotoModel = defineModel("FamilyPhoto", familyPhotoSchema);
export type FamilyPhotoRow = InferSchemaType<typeof familyPhotoSchema>;

// Work package: gallery (the picture walls titan.tf/weare and /history, and
// the players' screenshots on the pages of maps, set "maps").
//
// One row per picture. The files are on R2 under the row's `key`
// (`@hype/contracts/gallery`); rows come from the archive import of the old
// mini-sites (source "archive") and from accepted screenshot submissions
// ("submission"). Staff hide a picture instead of deleting it. A video is the
// row of its still, with `video` set.
import { GALLERY_STORED_SETS } from "@hype/contracts/gallery";
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const galleryImageSchema = new Schema(
	{
		caption: { maxlength: 300, type: String },
		/** Average colour of the picture ("#3a4f6b"). */
		color: { default: "#808080", type: String },
		/** Who took it (submissions). */
		credit: {
			type: new Schema(
				{
					name: { required: true, type: String },
					steamId: { type: String },
					userId: { ref: "User", type: ObjectId },
				},
				{ _id: false }
			),
		},
		/** Original file type (`gallery/<set>/orig/<key>.<ext>`). */
		ext: { default: "jpg", type: String },
		height: { min: 1, required: true, type: Number },
		hidden: { default: false, type: Boolean },
		hiddenAt: { type: Date },
		hiddenBy: { ref: "User", type: ObjectId },
		/** 12 hex digits, the R2 object name of every stored version. */
		key: { match: /^[0-9a-f]{12}$/, required: true, type: String },
		map: { maxlength: 100, type: String },
		/** Original file name. */
		name: { maxlength: 200, required: true, type: String },
		set: { enum: GALLERY_STORED_SETS, required: true, type: String },
		/** Original file size in bytes. */
		size: { min: 0, type: Number },
		source: {
			enum: ["archive", "submission"],
			required: true,
			type: String,
		},
		/**
		 * The time the wall sorts by: a Steam screenshot's name time, else the
		 * file date on the old server, else the upload time.
		 */
		takenAt: { required: true, type: Date },
		/** Set "maps": staff chose it as its map's thumbnail (one per map). */
		thumbnail: { type: Boolean },
		/** Set on a video: the picture above is its still. */
		video: {
			type: new Schema(
				{
					bytes: { min: 1, required: true, type: Number },
					seconds: { min: 0, type: Number },
				},
				{ _id: false }
			),
		},
		width: { min: 1, required: true, type: Number },
		/** Only this year is known (its tag); `takenAt` is then the year's end. */
		year: { type: Number },
	},
	{
		collection: "gallery_images",
		timestamps: { createdAt: true, updatedAt: false },
		versionKey: false,
	}
);
galleryImageSchema.index({ set: 1, key: 1 }, { unique: true });
// The wall: newest first per set, hidden rows left out.
galleryImageSchema.index({ set: 1, hidden: 1, takenAt: -1, _id: -1 });
// One map's gallery, what was added last first.
galleryImageSchema.index({ set: 1, map: 1, hidden: 1, _id: -1 });

export const GalleryImageModel = defineModel(
	"GalleryImage",
	galleryImageSchema
);
export type GalleryImage = InferSchemaType<typeof galleryImageSchema>;

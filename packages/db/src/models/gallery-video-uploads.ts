// Work package: gallery submissions, videos (#1141).
//
// GalleryVideoUpload: an mp4 a player is sending in parts. Its id is the id
// the submission gets when it is finished; until then the parts wait in the
// private bucket as one unfinished upload (`uploadId`). One per player: a new
// file takes the place of the one before. An upload nobody touches for a day
// is thrown away (job `gallery-video-sweep`).
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const galleryVideoUploadSchema = new Schema(
	{
		/** The bucket has put the parts together (a retried finish skips it). */
		assembledAt: { type: Date },
		createdAt: { default: () => new Date(), required: true, type: Date },
		fileName: { maxlength: 200, required: true, type: String },
		/** A finish is running since then. */
		finishingAt: { type: Date },
		/** The file's own time (ms) in the player's browser. */
		modified: { required: true, type: Number },
		parts: [
			new Schema(
				{
					etag: { required: true, type: String },
					number: { min: 1, required: true, type: Number },
					sha256: { required: true, type: String },
				},
				{ _id: false }
			),
		],
		/** Bytes of the whole file, as said at the start; every part is held to it. */
		size: { min: 1, required: true, type: Number },
		/** The start or the last part: what the clean-up goes by. */
		touchedAt: { default: () => new Date(), required: true, type: Date },
		/** The bucket's name for the unfinished upload. */
		uploadId: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId, unique: true },
	},
	{ collection: "gallery_video_uploads", versionKey: false }
);
galleryVideoUploadSchema.index({ touchedAt: 1 });

export const GalleryVideoUploadModel = defineModel(
	"GalleryVideoUpload",
	galleryVideoUploadSchema
);
export type GalleryVideoUploadDoc = InferSchemaType<
	typeof galleryVideoUploadSchema
>;

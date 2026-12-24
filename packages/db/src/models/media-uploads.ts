// Work package: picture uploads (`/api/media/uploads`, apps/server
// services/media).
//
// One row per picture a player uploaded to the media bucket (Cloudflare R2).
// The file's object name is `key`; it is public at the media address. A
// removed picture keeps its row (`removedAt`), so it still counts against the
// uploader's hourly and daily caps and staff can see who sent it.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const mediaUploadSchema = new Schema(
	{
		animated: { default: false, type: Boolean },
		/**
		 * The try the page named, once the file is stored: the same try sent
		 * again after a lost answer is this picture (#1721).
		 */
		attempt: { maxlength: 64, type: String },
		/** Size of the stored file. */
		bytes: { min: 1, required: true, type: Number },
		height: { min: 1, required: true, type: Number },
		/** Object name in the bucket, `uploads/<32 random hex>.<ext>`. */
		key: { maxlength: 200, required: true, type: String },
		removedAt: { type: Date },
		/** Who removed it: the uploader or a staff member. */
		removedBy: { ref: "User", type: ObjectId },
		/** Stored type: image/webp for every still, the animation's own type. */
		type: { enum: ["image/gif", "image/webp"], required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
		width: { min: 1, required: true, type: Number },
	},
	{
		collection: "media_uploads",
		timestamps: { createdAt: true, updatedAt: false },
		versionKey: false,
	}
);
// The caps (an account's uploads in the last hour and day) and its list.
mediaUploadSchema.index({ userId: 1, createdAt: -1 });
mediaUploadSchema.index({ key: 1 }, { unique: true });

/**
 * The space the pictures take together: one document, `uploads`. Written in
 * the same transaction as the rows above (services/media/space.ts).
 */
const mediaUsageSchema = new Schema(
	{
		_id: { required: true, type: String },
		/** When staff were told that the pictures are near the limit. */
		alertedAt: { type: Date },
		bytes: { default: 0, required: true, type: Number },
	},
	{ collection: "media_usage", versionKey: false }
);

export const MediaUsageModel = defineModel("MediaUsage", mediaUsageSchema);

export const MediaUploadModel = defineModel("MediaUpload", mediaUploadSchema);
export type MediaUploadRow = InferSchemaType<typeof mediaUploadSchema>;

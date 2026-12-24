// Zod shapes of the picture upload routes (`/api/media/uploads`): the server
// validates and documents with them, the route tests parse with them. The
// paths, limits and error codes are in ./media-uploads (import-free).

import { z } from "zod";

import {
	MEDIA_UPLOAD_ATTEMPT_FIELD,
	MEDIA_UPLOAD_FIELD,
	type MediaUpload,
	type MediaUploadRemoved,
	type MediaUploadStatus,
} from "./media-uploads";

/** POST body (multipart): the file, and the try it belongs to. */
export const mediaUploadFormSchema = z.object({
	[MEDIA_UPLOAD_ATTEMPT_FIELD]: z.uuid().optional(),
	[MEDIA_UPLOAD_FIELD]: z.instanceof(File, {
		message: `Send the picture as the file field "${MEDIA_UPLOAD_FIELD}"`,
	}),
});

/** A picture's id: the random name in its address, without the ending. */
const uploadId = z.string().regex(/^[a-f0-9]{32}$/, "Not an upload id");

/** DELETE path: the upload's id. */
export const mediaUploadParamSchema = z.object({ id: uploadId });

export const mediaUploadSchema: z.ZodType<MediaUpload> = z.object({
	animated: z.boolean(),
	bytes: z.number().int().positive(),
	height: z.number().int().positive(),
	id: uploadId,
	type: z.enum(["image/gif", "image/webp"]),
	url: z.url(),
	width: z.number().int().positive(),
});

export const mediaUploadRemovedSchema: z.ZodType<MediaUploadRemoved> = z.object(
	{ removed: z.literal(true) }
);

export const mediaUploadStatusSchema: z.ZodType<MediaUploadStatus> = z.object({
	enabled: z.boolean(),
	limits: z.object({
		animatedBytes: z.number().int().positive(),
		perDay: z.number().int().positive(),
		perHour: z.number().int().positive(),
		stillBytes: z.number().int().positive(),
	}),
});

// Zod shapes of the video routes of the We Are Titan wall
// (`/api/gallery/submissions/videos`). Limits, paths and codes are in
// ./gallery-videos.
import { z } from "zod";

import { gallerySubmitFormSchema } from "./gallery-submissions-schemas";
import {
	GALLERY_VIDEO_FIELDS as FIELDS,
	GALLERY_VIDEO_LIMITS,
	videoPartCount,
} from "./gallery-videos";

const objectId = z.string().regex(/^[a-f0-9]{24}$/i, "Invalid id");

/** POST /videos. The size is looked at by the service (its own answer). */
export const galleryVideoStartSchema = z.object({
	fileName: z.string().trim().min(1).max(200),
	/** The file's own time (ms): tells it from another of the same name. */
	modified: z.number().int().min(0).max(8.64e15),
	size: z.number().int().min(1),
});
export type GalleryVideoStart = z.infer<typeof galleryVideoStartSchema>;

/** Where an upload stands. */
export const galleryVideoUploadSchema = z.object({
	/** The parts that are here already. */
	got: z.array(z.number().int()),
	id: z.string(),
});
export type GalleryVideoUpload = z.infer<typeof galleryVideoUploadSchema>;

export const galleryVideoPartQuerySchema = z.object({
	part: z.coerce
		.number()
		.int()
		.min(1)
		.max(videoPartCount(GALLERY_VIDEO_LIMITS.uploadBytes)),
	upload: objectId,
});

/** POST /videos/finish (multipart): the still and what the player says. */
export const galleryVideoFinishFormSchema = gallerySubmitFormSchema
	.omit({ [FIELDS.place]: true })
	.extend({
		[FIELDS.file]: z.instanceof(File, {
			message: `Send a still of the video as the file field "${FIELDS.file}"`,
		}),
		[FIELDS.own]: z.enum(["true", "on"], {
			message: "Confirm that you recorded this video yourself",
		}),
		[FIELDS.upload]: objectId,
	});

export const galleryVideoStoppedSchema = z.object({
	stopped: z.literal(true),
});

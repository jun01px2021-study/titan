/**
 * Short videos for the We Are Titan wall (#1141): a player sends in an mp4 of
 * up to 1 GB with a still made from it in their browser. It joins the queue of
 * the screenshots (./gallery-submissions) and counts toward the same daily
 * limit. Accepted, the still hangs on the wall and the video plays when
 * someone opens it.
 *
 * Import-free apart from the screenshot limits (no zod), so the site's form
 * can read it; the shapes are in ./gallery-videos-schemas.
 *
 * Routes (apps/server/src/routes/gallery-videos.ts), under
 * `/api/gallery/submissions`:
 *   POST   /videos          start an upload, or take up your open one again
 *   POST   /videos/part     one part of the file (its bytes)
 *   POST   /videos/finish   multipart: upload, file (the still), year, caption?, map?, own, showName?
 *   DELETE /videos/:id      stop your upload and drop what was sent
 *   GET    /:id/video       the video (uploader or staff), in ranges
 */
import {
	GALLERY_SUBMISSION_FIELDS,
	GALLERY_SUBMISSION_LIMITS,
	GALLERY_SUBMISSIONS_PATH,
} from "./gallery-submissions";

export const GALLERY_VIDEOS_PATH = `${GALLERY_SUBMISSIONS_PATH}/videos`;
export const GALLERY_VIDEO_PART_PATH = `${GALLERY_VIDEOS_PATH}/part`;
export const GALLERY_VIDEO_FINISH_PATH = `${GALLERY_VIDEOS_PATH}/finish`;

const MIB = 1024 * 1024;

export const GALLERY_VIDEO_LIMITS = {
	/** Largest video: 1 GB, counted on the stored bytes. */
	uploadBytes: 1024 * MIB,
	/** Every part but the last (the smallest part a bucket takes). */
	partBytes: 5 * MIB,
	/** Request body of the finish route: the still and the form around it. */
	finishBodyBytes: GALLERY_SUBMISSION_LIMITS.bodyBytes,
	/** An upload nobody sent a part of for this long is thrown away. */
	idleHours: 24,
} as const;

/** The file type the form takes (the server reads the bytes). */
export const GALLERY_VIDEO_TYPE = "video/mp4";

/** Multipart field names of the finish route: the still is `file`. */
export const GALLERY_VIDEO_FIELDS = {
	...GALLERY_SUBMISSION_FIELDS,
	/** The id the start route gave. */
	upload: "upload",
} as const;

/** Error codes on top of the screenshots' own. */
export const GALLERY_VIDEO_ERROR_CODES = {
	busy: "VIDEO_FINISHING",
	closed: "VIDEOS_CLOSED",
	duplicate: "VIDEO_DUPLICATE",
	incomplete: "VIDEO_PARTS_MISSING",
	notAVideo: "VIDEO_NOT_AN_MP4",
	partSize: "VIDEO_PART_SIZE",
	range: "VIDEO_RANGE",
	tooLarge: "VIDEO_TOO_LARGE",
	uploadGone: "VIDEO_UPLOAD_NOT_FOUND",
} as const;

/** Parts of a file of `size` bytes; they count from 1. */
export const videoPartCount = (size: number): number =>
	Math.ceil(size / GALLERY_VIDEO_LIMITS.partBytes);

/** Bytes of part `part`; 0 when the file has no such part. */
export const videoPartSize = (size: number, part: number): number =>
	part < 1
		? 0
		: Math.max(
				0,
				Math.min(
					GALLERY_VIDEO_LIMITS.partBytes,
					size - (part - 1) * GALLERY_VIDEO_LIMITS.partBytes
				)
			);

/** Where an accepted video is, under the public address of its set. */
export const galleryVideoFile = (key: string): string => `video/${key}.mp4`;

/**
 * Picture uploads (`/api/media/uploads`): a signed-in player sends a picture,
 * the server keeps it in the media bucket (Cloudflare R2) and answers the
 * public address it is served from. Shared by the server, the site's upload
 * fields and the editors. Screenshot submissions (#572) and paste upload
 * (#413) use the same storage.
 *
 *   GET     /status   whether uploads are set up, and the limits    anyone
 *   POST    /         multipart with one file field "file"          signed in
 *   DELETE  /:id      removes the picture                           uploader or staff
 *
 * A picture shown in a Workshop look (#1630) stays with it when its uploader
 * removes it or leaves; only staff can remove that one. One in an art contest
 * (#404) stays as long as its entry does.
 *
 * The type is read from the file's bytes, never its name: PNG, JPEG, WebP or
 * GIF. A still picture is re-encoded to WebP without metadata (camera, GPS);
 * an animated GIF or WebP is kept as sent, its metadata blocks removed.
 *
 * Import-free, so a page can read the limits without pulling in a schema.
 */

export const MEDIA_UPLOADS_PATH = "/api/media/uploads";

/** The multipart field of the picture. */
export const MEDIA_UPLOAD_FIELD = "file";

/**
 * The optional multipart field that names a try: a UUID the page keeps until
 * it has an answer. The same one again gives the picture already stored.
 */
export const MEDIA_UPLOAD_ATTEMPT_FIELD = "attempt";

/** What a file picker offers; the server still reads the type from the bytes. */
export const MEDIA_UPLOAD_ACCEPT = "image/png,image/jpeg,image/webp,image/gif";

const MIB = 1024 * 1024;

export const MEDIA_UPLOAD_LIMITS = {
	/** An animated GIF or WebP, kept as sent. */
	animatedBytes: 5 * MIB,
	/** The longer side of an animation (read from its header, never decoded). */
	animatedEdge: 4096,
	/** The whole upload request: the largest picture and its multipart frame. */
	bodyBytes: 8 * MIB + 64 * 1024,
	/** Removals one account may ask for in an hour. */
	deletesPerHour: 120,
	/** Pictures one account may store in a day (removed ones still count). */
	perDay: 100,
	/** Pictures one account may store in an hour (removed ones still count). */
	perHour: 30,
	/** Upload requests one account may send in an hour, refused ones too. */
	requestsPerHour: 60,
	/** The longer side of a still picture the server will decode. */
	stillEdge: 16_384,
	/** A still picture as sent. */
	stillBytes: 8 * MIB,
	/** Width times height of a still picture the server will decode (8K). */
	stillPixels: 7680 * 4320,
	/** The longer side of a stored still; a larger one is scaled down. */
	storedEdge: 4096,
} as const;

export const MEDIA_UPLOAD_ERROR_CODES = {
	/** The daily cap of the account is used up. */
	dailyCap: "MEDIA_DAILY_CAP",
	/** Wider, taller or more pixels than the server takes. */
	dimensions: "MEDIA_DIMENSIONS",
	/** Only the uploader or staff may remove a picture. */
	forbidden: "MEDIA_FORBIDDEN",
	/** The hourly cap of the account is used up. */
	hourlyCap: "MEDIA_HOURLY_CAP",
	/** An art contest shows the picture: its player takes the entry back first. */
	inContest: "MEDIA_IN_CONTEST",
	/** A Workshop look shows the picture: only staff may remove it. */
	inWorkshop: "MEDIA_IN_WORKSHOP",
	/** The bytes are not a PNG, JPEG, WebP or GIF picture. */
	notAPicture: "MEDIA_NOT_A_PICTURE",
	/** No such picture, or it was removed. */
	notFound: "MEDIA_NOT_FOUND",
	/** The server has no media bucket, or no limit for all pictures together. */
	notSetUp: "MEDIA_NOT_SET_UP",
	/** The bucket did not take the file; nothing was kept. */
	storageFailed: "MEDIA_STORAGE_FAILED",
	/** All pictures together are at the server's limit; links still work. */
	storageFull: "MEDIA_STORAGE_FULL",
	/** The file is over its size limit. */
	tooLarge: "MEDIA_TOO_LARGE",
	/** The picture is damaged and could not be read. */
	unreadable: "MEDIA_UNREADABLE",
} as const;

/** The stored types: a still is always WebP, an animation keeps its own. */
export type MediaUploadType = "image/gif" | "image/webp";

/** GET /status. */
export interface MediaUploadStatus {
	/** False: the site shows the link box only. */
	enabled: boolean;
	limits: {
		animatedBytes: number;
		perDay: number;
		perHour: number;
		stillBytes: number;
	};
}

/** The body of a POST: the picture as stored. */
export interface MediaUpload {
	animated: boolean;
	/** Size of the stored file. */
	bytes: number;
	height: number;
	/** The random file name in `url`, without its ending. */
	id: string;
	type: MediaUploadType;
	/** Public address of the picture. */
	url: string;
	width: number;
}

/** The body of a DELETE. */
export interface MediaUploadRemoved {
	removed: true;
}

/** The size a picture of `animated` kind may have, as sent. */
export const mediaUploadMaxBytes = (animated: boolean): number =>
	animated ? MEDIA_UPLOAD_LIMITS.animatedBytes : MEDIA_UPLOAD_LIMITS.stillBytes;

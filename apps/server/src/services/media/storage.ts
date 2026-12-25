// The media bucket (Cloudflare R2 in production) and the public address its
// objects are served from. Both come from config (MEDIA_S3_* and
// MEDIA_PUBLIC_URL in .env.schema) and neither has a default, so nothing is
// switched on by accident. With any of the five unset there is no bucket: the
// upload routes answer 503 MEDIA_NOT_SET_UP and the site keeps its link boxes.
// A bucket alone does not open uploads: they also need a limit (./space).

import { ENV } from "../../env.server";
import {
	type CachePurgeEnv,
	cachePurgeFromEnv,
	purgeOnDelete,
} from "../../lib/cache-purge";
import { s3Storage } from "../../lib/s3-storage";
import type { UploadStorage } from "../../lib/upload-storage";

/** Folder of the player uploads in the bucket (the gallery has `gallery/`). */
export const UPLOADS_PREFIX = "uploads/";

export interface MediaBucket {
	/** The public address of an object. */
	publicUrl: (key: string) => string;
	storage: UploadStorage;
}

export interface MediaEnv extends CachePurgeEnv {
	MEDIA_PUBLIC_URL?: string;
	MEDIA_S3_ACCESS_KEY_ID?: string;
	MEDIA_S3_BUCKET?: string;
	MEDIA_S3_ENDPOINT?: string;
	MEDIA_S3_SECRET_ACCESS_KEY?: string;
}

const TRAILING_SLASHES = /\/+$/;

/** The base address, a slash and the key, whatever slashes the config has. */
export const publicUrlOf = (base: string, key: string): string =>
	`${base.replace(TRAILING_SLASHES, "")}/${key}`;

/** The bucket the config describes, or null when uploads are not set up. */
export function mediaBucketFromEnv(env: MediaEnv): MediaBucket | null {
	const endpoint = env.MEDIA_S3_ENDPOINT?.trim();
	const accessKeyId = env.MEDIA_S3_ACCESS_KEY_ID?.trim();
	const secretAccessKey = env.MEDIA_S3_SECRET_ACCESS_KEY?.trim();
	const bucketName = env.MEDIA_S3_BUCKET?.trim();
	const base = env.MEDIA_PUBLIC_URL?.trim();
	if (!(endpoint && accessKeyId && secretAccessKey && bucketName && base)) {
		return null;
	}
	const publicUrl = (key: string) => publicUrlOf(base, key);
	const storage = s3Storage({
		accessKeyId,
		bucket: bucketName,
		endpoint,
		secretAccessKey,
	});
	// A deleted picture must not stay open from Cloudflare's copy.
	const purge = cachePurgeFromEnv(env);
	return {
		publicUrl,
		storage: purge ? purgeOnDelete(storage, publicUrl, purge) : storage,
	};
}

let bucket: MediaBucket | null | undefined;

/** The configured bucket (built once), or null when uploads are not set up. */
export function mediaBucket(): MediaBucket | null {
	if (bucket === undefined) {
		bucket = mediaBucketFromEnv(ENV as MediaEnv);
	}
	return bucket;
}

/** Swap the bucket (tests: memory, failing or none). Returns the previous one. */
export function setMediaBucket(
	next: MediaBucket | null | undefined
): MediaBucket | null | undefined {
	const previous = bucket;
	bucket = next;
	return previous;
}

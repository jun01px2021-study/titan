// What a map add talks to (titantf/titan#1489): the private bucket its parts
// wait in, the bucket behind FastDL, Steam, and bzip2. Each bucket is a
// setting of the API server; without it the step waits and says its name.
import { ENV } from "../../../env.server";
import { parseBucketUrl } from "../../../lib/create-only-bucket";
import {
	type MultipartBucket,
	multipartBucket,
} from "../../../lib/multipart-bucket";
import { s3Storage } from "../../../lib/s3-storage";
import { gridFsStorage, type UploadStorage } from "../../../lib/upload-storage";
import type { Bytes } from "./bytes";
import { MapAddWait } from "./errors";
import { packMap } from "./pack";
import { type SteamName, type WorkshopItem, workshopItem } from "./workshop";
import {
	type WorkshopFile,
	withWorkshopFile,
	workshopFileName,
} from "./workshop-files";

const FASTDL_SETTING = "WORKSHOP_FASTDL_BUCKET_URL";
const PARTS_SETTING = "MEDIA_S3_PENDING_BUCKET";

export interface MapAddTargets {
	/** Null: its setting is empty. */
	fastdl: () => MultipartBucket | null;
	pack: (file: AsyncIterable<Uint8Array>) => AsyncIterable<Bytes>;
	/** Null: its setting is empty. */
	parts: () => UploadStorage | null;
	workshopFile: (
		manifestId: string,
		use: (file: WorkshopFile) => Promise<void>
	) => Promise<void>;
	/** What the item's map file is called on Steam. */
	workshopFileName: (manifestId: string) => Promise<SteamName>;
	workshopItem: (id: string) => Promise<WorkshopItem>;
}

/** The bucket players get maps from, as staff sounds do (#679). */
function fastdlFromEnv(): MultipartBucket | null {
	const config = parseBucketUrl(FASTDL_SETTING, ENV[FASTDL_SETTING]);
	return config ? multipartBucket(config) : null;
}

export interface PartsEnv {
	MEDIA_S3_ACCESS_KEY_ID?: string;
	MEDIA_S3_BUCKET?: string;
	MEDIA_S3_ENDPOINT?: string;
	MEDIA_S3_PENDING_BUCKET?: string;
	MEDIA_S3_SECRET_ACCESS_KEY?: string;
}

/** Never the media bucket: that one is public, and nobody checked the file yet. */
export function partsFromEnv(env: PartsEnv): UploadStorage | null {
	const bucket = env.MEDIA_S3_PENDING_BUCKET?.trim();
	const accessKeyId = env.MEDIA_S3_ACCESS_KEY_ID?.trim();
	const endpoint = env.MEDIA_S3_ENDPOINT?.trim();
	const secretAccessKey = env.MEDIA_S3_SECRET_ACCESS_KEY?.trim();
	if (
		!(bucket && accessKeyId && endpoint && secretAccessKey) ||
		bucket === env.MEDIA_S3_BUCKET?.trim()
	) {
		return null;
	}
	return s3Storage({ accessKeyId, bucket, endpoint, secretAccessKey });
}

let targets: MapAddTargets = {
	fastdl: fastdlFromEnv,
	pack: (file) => packMap(file),
	// In development GridFS stands in, as for screenshots (services/gallery).
	parts: () =>
		partsFromEnv(ENV as PartsEnv) ??
		(ENV.NODE_ENV === "production" ? null : gridFsStorage("map_add_parts")),
	workshopFile: withWorkshopFile,
	workshopFileName,
	workshopItem: (id) => workshopItem(id),
};

export const mapAddTargets = (): MapAddTargets => targets;

/** Swap the targets (tests: memory). Returns the previous ones. */
export function setMapAddTargets(next: MapAddTargets): MapAddTargets {
	const previous = targets;
	targets = next;
	return previous;
}

const missing = (setting: string, what: string) =>
	new MapAddWait(
		`The API server has no ${setting} setting, so ${what}. This goes on by itself once it is set.`
	);

export function fastdlBucket(): MultipartBucket {
	const bucket = targets.fastdl();
	if (!bucket) {
		throw missing(FASTDL_SETTING, "the map cannot be put on FastDL");
	}
	return bucket;
}

export function partsBucket(): UploadStorage {
	const storage = targets.parts();
	if (!storage) {
		throw missing(PARTS_SETTING, "there is no place to keep the files");
	}
	return storage;
}

/** A setting that is there but wrong counts as missing. */
function isReady(open: () => unknown): boolean {
	try {
		return open() !== null;
	} catch {
		return false;
	}
}

export const storageReady = (): boolean => isReady(() => targets.fastdl());
export const uploadsReady = (): boolean => isReady(() => targets.parts());

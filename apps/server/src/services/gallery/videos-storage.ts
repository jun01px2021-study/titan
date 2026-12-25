// Where the videos of the photo wall are kept (#1141). The same two buckets as
// the screenshots (./submissions-storage.ts):
//   pending  private: the mp4 while it is sent in parts, and until staff
//            decide. Nobody gets its address: the API hands it out in ranges
//   media    public: an accepted video, beside its still
// A video goes through this server part by part and never whole, and the
// buckets copy an accepted one between themselves. GridFS cannot do either, so
// without the bucket settings the wall takes pictures only.
import { ENV } from "../../env.server";
import {
	type BucketBytes,
	bucketRequests,
	type FetchLike,
	joinParts,
	startParts,
} from "../../lib/bucket-request";
import { encodePath } from "../../lib/sigv4";
import { GALLERY_CACHE_CONTROL } from "./images-keys";
import {
	type SubmissionsEnv,
	submissionStoresFromEnv,
} from "./submissions-storage";

/** The private object of a submission's video, beside its still. */
export const pendingVideoKey = (submissionId: string): string =>
	`submissions/${submissionId}.mp4`;

export interface VideoStore {
	/** Drops an unfinished upload. Not an error when there is none. */
	abort: (key: string, uploadId: string) => Promise<void>;
	/** Makes the private file of its parts, their tags in order. */
	join: (key: string, uploadId: string, tags: string[]) => Promise<void>;
	/** Copies the private file to the public address `to`. */
	publish: (key: string, to: string) => Promise<void>;
	/** Stores part `part` (from 1). Null when the upload is gone. */
	putPart: (
		key: string,
		uploadId: string,
		part: number,
		bytes: BucketBytes
	) => Promise<string | null>;
	/** Bytes `start` to `end` (both included); null when there is no file. */
	read: (
		key: string,
		start: number,
		end: number
	) => Promise<BucketBytes | null>;
	/** Not an error when there is none. */
	remove: (key: string) => Promise<void>;
	removePublic: (key: string) => Promise<void>;
	/** Bytes of the private file; null when there is none. */
	size: (key: string) => Promise<number | null>;
	/** Starts an upload in parts; answers its id. */
	start: (key: string) => Promise<string>;
}

const VIDEO_TYPE = { "content-type": "video/mp4" };

/** The two buckets the config describes, or null when a setting is missing. */
export function videoStoreFromEnv(
	env: SubmissionsEnv,
	send?: FetchLike
): VideoStore | null {
	// The same rule as for the screenshots: both buckets, and not the same one.
	if (!submissionStoresFromEnv(env)) {
		return null;
	}
	const account = {
		accessKeyId: env.MEDIA_S3_ACCESS_KEY_ID?.trim() ?? "",
		endpoint: env.MEDIA_S3_ENDPOINT?.trim() ?? "",
		secretAccessKey: env.MEDIA_S3_SECRET_ACCESS_KEY?.trim() ?? "",
	};
	const pendingBucket = env.MEDIA_S3_PENDING_BUCKET?.trim() ?? "";
	const pending = bucketRequests({ ...account, bucket: pendingBucket }, send);
	const media = bucketRequests(
		{ ...account, bucket: env.MEDIA_S3_BUCKET?.trim() ?? "" },
		send
	);
	const removeFrom = async (
		bucket: typeof pending,
		key: string,
		query?: Record<string, string>
	) => {
		const res = await bucket.request({
			key,
			method: "DELETE",
			...(query ? { query } : {}),
		});
		if (!(res.ok || res.status === 404)) {
			throw bucket.refused("DELETE", res.status);
		}
	};
	return {
		abort: (key, uploadId) => removeFrom(pending, key, { uploadId }),
		join: (key, uploadId, tags) => joinParts(pending, key, uploadId, tags),
		async publish(key, to) {
			await media.answered("the copy", {
				headers: {
					...VIDEO_TYPE,
					"cache-control": GALLERY_CACHE_CONTROL,
					"x-amz-copy-source": encodePath(`/${pendingBucket}/${key}`),
					"x-amz-metadata-directive": "REPLACE",
				},
				key: to,
				method: "PUT",
			});
		},
		async putPart(key, uploadId, part, bytes) {
			const res = await pending.request({
				body: bytes,
				key,
				method: "PUT",
				query: { partNumber: String(part), uploadId },
			});
			if (res.status === 404) {
				return null;
			}
			const tag = res.headers.get("etag");
			if (!(res.ok && tag)) {
				throw pending.refused(`part ${part}`, res.status);
			}
			return tag;
		},
		async read(key, start, end) {
			const res = await pending.request({
				headers: { range: `bytes=${start}-${end}` },
				key,
				method: "GET",
			});
			if (res.status === 404) {
				return null;
			}
			// Anything but the range could be the whole file.
			if (res.status !== 206) {
				throw pending.refused("a range", res.status);
			}
			return new Uint8Array(await res.arrayBuffer());
		},
		remove: (key) => removeFrom(pending, key),
		removePublic: (key) => removeFrom(media, key),
		async size(key) {
			const res = await pending.request({ key, method: "HEAD" });
			if (res.status === 404) {
				return null;
			}
			const size = Number(res.headers.get("content-length") ?? Number.NaN);
			if (!(res.ok && Number.isSafeInteger(size))) {
				throw pending.refused("HEAD", res.status);
			}
			return size;
		},
		start: (key) => startParts(pending, key, VIDEO_TYPE),
	};
}

let cached: VideoStore | null | undefined;

/** The buckets, or null when the wall takes pictures only. */
export function videoStore(): VideoStore | null {
	if (cached === undefined) {
		cached = videoStoreFromEnv(ENV as SubmissionsEnv);
	}
	return cached;
}

/** Tests: use this one (null = pictures only); `undefined` reads the env again. */
export function setVideoStore(store: VideoStore | null | undefined): void {
	cached = store;
}

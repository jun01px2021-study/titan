// Big files into a bucket without holding them in memory: an upload in parts,
// and a copy that only succeeds while the target name is free. A file of a
// size nobody knows beforehand (a map packed on the way) goes to a name of its
// own first and is copied to its real name once it is whole, so players never
// get half a file and nothing is replaced. The SHA-256 of the file it was made
// from goes along (`x-amz-meta-src-sha256`), as in ./create-only-bucket.
import {
	type BucketBytes,
	bucketRequests,
	type FetchLike,
	joinParts,
	startParts,
} from "./bucket-request";
import type { BucketConfig } from "./create-only-bucket";
import { assertSafeKey } from "./s3-storage";
import { encodePath } from "./sigv4";

const SHA_HEADER = "x-amz-meta-src-sha256";
const OWNER_HEADER = "x-amz-meta-owner";
/** A copy can answer 200 and still have failed. */
const FAILED_RE = /<Error>/u;

export interface MultipartBucket {
	/** False when there is an object with the new name already. */
	copyToFree: (from: string, to: string) => Promise<boolean>;
	/** The file an object was made from ("" when it does not say); null: none. */
	find: (key: string) => Promise<{ sha256: string } | null>;
	/** Every part but the last must have the same size, 5 MiB or more. */
	putParts: (
		key: string,
		parts: AsyncIterable<BucketBytes>,
		meta: { contentType: string; owner: string; sha256: string }
	) => Promise<void>;
	/** Not an error when there is none. */
	remove: (key: string) => Promise<void>;
}

export function multipartBucket(
	config: BucketConfig,
	send: FetchLike = fetch
): MultipartBucket {
	const requests = bucketRequests(config, send);
	const { refused, request } = requests;

	const sendParts = async (
		key: string,
		uploadId: string,
		parts: AsyncIterable<BucketBytes>
	): Promise<void> => {
		const tags: string[] = [];
		for await (const body of parts) {
			const partNumber = tags.length + 1;
			const res = await request({
				body,
				key,
				method: "PUT",
				query: { partNumber: String(partNumber), uploadId },
			});
			const tag = res.headers.get("etag");
			if (!(res.ok && tag)) {
				throw refused(`part ${partNumber}`, res.status);
			}
			tags.push(tag);
		}
		if (tags.length === 0) {
			throw new Error(`Bucket ${config.bucket}: there is nothing to store`);
		}
		await joinParts(requests, key, uploadId, tags);
	};

	return {
		async copyToFree(from, to) {
			assertSafeKey(from);
			const res = await request({
				headers: {
					// R2's own header: copy only when the new name is free.
					"cf-copy-destination-if-none-match": "*",
					"x-amz-copy-source": encodePath(`/${config.bucket}/${from}`),
				},
				key: to,
				method: "PUT",
			});
			if (res.status === 412) {
				return false;
			}
			if (!res.ok || FAILED_RE.test(await res.text())) {
				throw refused("the copy", res.status);
			}
			return true;
		},
		async find(key) {
			const res = await request({ key, method: "HEAD" });
			if (res.status === 404) {
				return null;
			}
			if (!res.ok) {
				throw refused("HEAD", res.status);
			}
			return { sha256: res.headers.get(SHA_HEADER) ?? "" };
		},
		async putParts(key, parts, meta) {
			const uploadId = await startParts(requests, key, {
				"content-type": meta.contentType,
				[OWNER_HEADER]: meta.owner,
				[SHA_HEADER]: meta.sha256,
			});
			try {
				await sendParts(key, uploadId, parts);
			} catch (error) {
				// Parts of an upload that never ends would stay (and count).
				await request({ key, method: "DELETE", query: { uploadId } }).catch(
					() => null
				);
				throw error;
			}
		},
		async remove(key) {
			const res = await request({ key, method: "DELETE" });
			if (!(res.ok || res.status === 404)) {
				throw refused("DELETE", res.status);
			}
		},
	};
}

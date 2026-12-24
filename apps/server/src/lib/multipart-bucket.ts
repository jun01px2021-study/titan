// Big files into a bucket without holding them in memory: an upload in parts,
// and a copy that only succeeds while the target name is free. A file of a
// size nobody knows beforehand (a map packed on the way) goes to a name of its
// own first and is copied to its real name once it is whole, so players never
// get half a file and nothing is replaced. The SHA-256 of the file it was made
// from goes along (`x-amz-meta-src-sha256`), as in ./create-only-bucket.
import { createHash } from "node:crypto";

import type { BucketConfig } from "./create-only-bucket";
import { assertSafeKey } from "./s3-storage";
import { encodePath, encodeQuery, signV4 } from "./sigv4";

type Bytes = Uint8Array<ArrayBuffer>;

const SHA_HEADER = "x-amz-meta-src-sha256";
const OWNER_HEADER = "x-amz-meta-owner";
const TIMEOUT_MS = 5 * 60_000;
const UPLOAD_ID_RE = /<UploadId>([^<]+)<\/UploadId>/u;
/** Finishing an upload and a copy can answer 200 and still have failed. */
const FAILED_RE = /<Error>/u;
const NOTHING: Bytes = new Uint8Array();

export interface MultipartBucket {
	/** False when there is an object with the new name already. */
	copyToFree: (from: string, to: string) => Promise<boolean>;
	/** The file an object was made from ("" when it does not say); null: none. */
	find: (key: string) => Promise<{ sha256: string } | null>;
	/** Every part but the last must have the same size, 5 MiB or more. */
	putParts: (
		key: string,
		parts: AsyncIterable<Bytes>,
		meta: { contentType: string; owner: string; sha256: string }
	) => Promise<void>;
	/** Not an error when there is none. */
	remove: (key: string) => Promise<void>;
}

interface Call {
	body?: Bytes;
	headers?: Record<string, string>;
	key: string;
	method: "DELETE" | "HEAD" | "POST" | "PUT";
	query?: Record<string, string>;
}

type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export function multipartBucket(
	config: BucketConfig,
	send: FetchLike = fetch
): MultipartBucket {
	const request = async ({
		body = NOTHING,
		headers = {},
		key,
		method,
		query,
	}: Call): Promise<Response> => {
		assertSafeKey(key);
		const path = `/${config.bucket}/${key}`;
		const amzDate = `${new Date().toISOString().replace(/[-:]/gu, "").slice(0, 15)}Z`;
		const payloadHash = createHash("sha256").update(body).digest("hex");
		const signed = {
			...headers,
			host: new URL(config.endpoint).host,
			"x-amz-content-sha256": payloadHash,
			"x-amz-date": amzDate,
		};
		const authorization = signV4({
			accessKeyId: config.accessKeyId,
			amzDate,
			headers: signed,
			method,
			path,
			payloadHash,
			...(query ? { query } : {}),
			region: "auto",
			secretAccessKey: config.secretAccessKey,
		});
		const { host: _host, ...sent } = signed;
		const search = query ? `?${encodeQuery(query)}` : "";
		return await send(`${config.endpoint}${encodePath(path)}${search}`, {
			...(body.length > 0 ? { body } : {}),
			headers: { ...sent, authorization },
			method,
			// A signed request is never sent on to another address.
			redirect: "error",
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
	};
	const refused = (what: string, status: number) =>
		new Error(`Bucket ${config.bucket}: ${what} answered ${status}`);
	const answered = async (what: string, call: Call): Promise<string> => {
		const res = await request(call);
		const text = await res.text();
		if (!res.ok || FAILED_RE.test(text)) {
			throw refused(what, res.status);
		}
		return text;
	};

	const sendParts = async (
		key: string,
		uploadId: string,
		parts: AsyncIterable<Bytes>
	): Promise<void> => {
		const list: string[] = [];
		for await (const body of parts) {
			const partNumber = list.length + 1;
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
			list.push(
				`<Part><PartNumber>${partNumber}</PartNumber><ETag>${tag}</ETag></Part>`
			);
		}
		if (list.length === 0) {
			throw new Error(`Bucket ${config.bucket}: there is nothing to store`);
		}
		await answered("finishing the upload", {
			body: new TextEncoder().encode(
				`<CompleteMultipartUpload>${list.join("")}</CompleteMultipartUpload>`
			),
			headers: { "content-type": "application/xml" },
			key,
			method: "POST",
			query: { uploadId },
		});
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
			const text = await answered("starting the upload", {
				headers: {
					"content-type": meta.contentType,
					[OWNER_HEADER]: meta.owner,
					[SHA_HEADER]: meta.sha256,
				},
				key,
				method: "POST",
				query: { uploads: "" },
			});
			const uploadId = UPLOAD_ID_RE.exec(text)?.[1];
			if (!uploadId) {
				throw new Error(`Bucket ${config.bucket}: the upload got no id`);
			}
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

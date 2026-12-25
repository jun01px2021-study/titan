// Signed requests to one bucket (Cloudflare R2, S3 API), and the start and end
// of an upload in parts. Used by ./multipart-bucket and by the videos of the
// photo wall (services/gallery/videos-storage.ts).
import { createHash } from "node:crypto";

import type { BucketConfig } from "./create-only-bucket";
import { assertSafeKey } from "./s3-storage";
import { encodePath, encodeQuery, signV4 } from "./sigv4";

export type BucketBytes = Uint8Array<ArrayBuffer>;

const TIMEOUT_MS = 5 * 60_000;
const UPLOAD_ID_RE = /<UploadId>([^<]+)<\/UploadId>/u;
/** Finishing an upload and a copy can answer 200 and still have failed. */
const FAILED_RE = /<Error>/u;
const NOTHING: BucketBytes = new Uint8Array();

export interface BucketCall {
	body?: BucketBytes;
	headers?: Record<string, string>;
	key: string;
	method: "DELETE" | "GET" | "HEAD" | "POST" | "PUT";
	query?: Record<string, string>;
}

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export interface BucketRequests {
	/** The answer's text; throws when the bucket refused `what`. */
	answered: (what: string, call: BucketCall) => Promise<string>;
	refused: (what: string, status: number) => Error;
	request: (call: BucketCall) => Promise<Response>;
}

export function bucketRequests(
	config: BucketConfig,
	send: FetchLike = fetch
): BucketRequests {
	const request = async ({
		body = NOTHING,
		headers = {},
		key,
		method,
		query,
	}: BucketCall): Promise<Response> => {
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
	return {
		async answered(what, call) {
			const res = await request(call);
			const text = await res.text();
			if (!res.ok || FAILED_RE.test(text)) {
				throw refused(what, res.status);
			}
			return text;
		},
		refused,
		request,
	};
}

/** Starts an upload in parts; answers its id. */
export async function startParts(
	bucket: BucketRequests,
	key: string,
	headers: Record<string, string>
): Promise<string> {
	const text = await bucket.answered("starting the upload", {
		headers,
		key,
		method: "POST",
		query: { uploads: "" },
	});
	const uploadId = UPLOAD_ID_RE.exec(text)?.[1];
	if (!uploadId) {
		throw new Error(`The upload of ${key} got no id`);
	}
	return uploadId;
}

/** Makes one object of the parts; `tags` in the order of the parts. */
export async function joinParts(
	bucket: BucketRequests,
	key: string,
	uploadId: string,
	tags: readonly string[]
): Promise<void> {
	const list = tags.map(
		(tag, at) =>
			`<Part><PartNumber>${at + 1}</PartNumber><ETag>${tag}</ETag></Part>`
	);
	await bucket.answered("finishing the upload", {
		body: new TextEncoder().encode(
			`<CompleteMultipartUpload>${list.join("")}</CompleteMultipartUpload>`
		),
		headers: { "content-type": "application/xml" },
		key,
		method: "POST",
		query: { uploadId },
	});
}

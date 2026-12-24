// AWS Signature Version 4 for one S3 request, for the few calls Bun's own S3
// client cannot make (create-only writes with metadata: ./create-only-bucket;
// uploads in parts and copies: ./multipart-bucket).
// Same signer as scripts/game/fastdl/sigv4.ts, which the image does not ship.
import { createHash, createHmac } from "node:crypto";

/** RFC 3986 encoding of one path segment, as SigV4 wants. */
const encodeSegment = (value: string): string =>
	encodeURIComponent(value).replace(
		/[!'()*]/gu,
		(c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
	);

/** A path with every segment encoded, slashes kept. */
export const encodePath = (path: string): string =>
	path.split("/").map(encodeSegment).join("/");

/** A query string in the order and encoding SigV4 wants; "" without one. */
export const encodeQuery = (query: Record<string, string> = {}): string =>
	Object.keys(query)
		.sort()
		.map((name) => `${encodeSegment(name)}=${encodeSegment(query[name] ?? "")}`)
		.join("&");

const hmac = (key: Buffer | string, data: string): Buffer =>
	createHmac("sha256", key).update(data).digest();

export interface SignInput {
	accessKeyId: string;
	/** Compact UTC time, `20130524T000000Z`. */
	amzDate: string;
	/** Lower-case header names with their values; must include `host`. */
	headers: Record<string, string>;
	method: string;
	/** Unencoded path, starting with `/`. */
	path: string;
	payloadHash: string;
	/** Unencoded; send the request with `encodeQuery` of the same values. */
	query?: Record<string, string>;
	region: string;
	secretAccessKey: string;
}

/** The `Authorization` header value of one request. */
export function signV4(input: SignInput): string {
	const day = input.amzDate.slice(0, 8);
	const names = Object.keys(input.headers).sort();
	const canonical = [
		input.method,
		encodePath(input.path),
		encodeQuery(input.query),
		names.map((n) => `${n}:${input.headers[n]?.trim()}\n`).join(""),
		names.join(";"),
		input.payloadHash,
	].join("\n");
	const scope = `${day}/${input.region}/s3/aws4_request`;
	const toSign = [
		"AWS4-HMAC-SHA256",
		input.amzDate,
		scope,
		createHash("sha256").update(canonical).digest("hex"),
	].join("\n");
	let key = hmac(`AWS4${input.secretAccessKey}`, day);
	for (const part of [input.region, "s3", "aws4_request"]) {
		key = hmac(key, part);
	}
	const signature = hmac(key, toSign).toString("hex");
	return `AWS4-HMAC-SHA256 Credential=${input.accessKeyId}/${scope}, SignedHeaders=${names.join(";")}, Signature=${signature}`;
}

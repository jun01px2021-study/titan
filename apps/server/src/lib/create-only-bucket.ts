// A bucket that is only ever added to. A write says `If-None-Match: *`, so
// the store itself refuses to replace an object, also when two writers race.
// Every object carries the SHA-256 of the file it was made from
// (`x-amz-meta-src-sha256`, as scripts/game/fastdl writes it): that tells
// "already there" from "another file has this name". The writer's own name goes
// along (`x-amz-meta-owner`), and only an object with that name is ever
// deleted: a file someone else put there stays, also when it is the same one.
import { createHash } from "node:crypto";

import { assertSafeKey } from "./s3-storage";
import { encodePath, signV4 } from "./sigv4";

const OWNER_HEADER = "x-amz-meta-owner";
const SHA_HEADER = "x-amz-meta-src-sha256";
const TIMEOUT_MS = 60_000;
const EMPTY = new Uint8Array();

/**
 * created: stored now; own: this owner stored it before; same: someone else
 * stored the same file; taken: another file has this name.
 */
export type PutResult = "created" | "own" | "same" | "taken";

export interface CreateOnlyBucket {
	/** Store a new object; one that is there already is left as it is. */
	putNew: (
		key: string,
		bytes: Uint8Array<ArrayBuffer>,
		meta: { contentType: string; owner: string; sha256: string }
	) => Promise<PutResult>;
	/** Delete the object this owner stored. False when there is none of theirs. */
	removeOwn: (key: string, owner: string) => Promise<boolean>;
}

export interface BucketConfig {
	accessKeyId: string;
	bucket: string;
	/** The S3 API origin, e.g. https://<account>.r2.cloudflarestorage.com. */
	endpoint: string;
	secretAccessKey: string;
}

/**
 * One setting per bucket: `https://<key id>:<secret>@<S3 host>/<bucket>`.
 * Null when it is empty; throws (without the value) when it cannot be read.
 */
export function parseBucketUrl(
	name: string,
	raw: string | undefined
): BucketConfig | null {
	const value = raw?.trim();
	if (!value) {
		return null;
	}
	const url = URL.canParse(value) ? new URL(value) : null;
	const bucket = url?.pathname.replaceAll("/", "") ?? "";
	const secure = url?.protocol === "https:";
	if (!(secure && url.username && url.password && bucket)) {
		throw new Error(
			`${name} is not https://<key id>:<secret>@<S3 host>/<bucket>`
		);
	}
	return {
		accessKeyId: decodeURIComponent(url.username),
		bucket,
		endpoint: url.origin,
		secretAccessKey: decodeURIComponent(url.password),
	};
}

type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export function createOnlyBucket(
	config: BucketConfig,
	send: FetchLike = fetch
): CreateOnlyBucket {
	const request = async (
		method: "DELETE" | "HEAD" | "PUT",
		key: string,
		headers: Record<string, string> = {},
		body: Uint8Array<ArrayBuffer> = EMPTY
	): Promise<Response> => {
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
			region: "auto",
			secretAccessKey: config.secretAccessKey,
		});
		const { host: _host, ...sent } = signed;
		return await send(`${config.endpoint}${encodePath(path)}`, {
			...(method === "PUT" ? { body } : {}),
			headers: { ...sent, authorization },
			method,
			// A signed request is never sent on to another address.
			redirect: "error",
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
	};
	const refused = (method: string, status: number) =>
		new Error(`Bucket ${config.bucket}: ${method} answered ${status}`);

	/** Who stored the object and from which file; null when there is none. */
	const stored = async (
		key: string
	): Promise<{ owner: string; sha256: string } | null> => {
		const res = await request("HEAD", key);
		if (res.status === 404) {
			return null;
		}
		if (!res.ok) {
			throw refused("HEAD", res.status);
		}
		return {
			owner: res.headers.get(OWNER_HEADER) ?? "",
			sha256: res.headers.get(SHA_HEADER) ?? "",
		};
	};

	return {
		async putNew(key, bytes, meta) {
			const res = await request(
				"PUT",
				key,
				{
					"content-type": meta.contentType,
					"if-none-match": "*",
					[OWNER_HEADER]: meta.owner,
					[SHA_HEADER]: meta.sha256,
				},
				bytes
			);
			if (res.ok) {
				return "created";
			}
			// 412: it exists; 409: another write of it is under way.
			if (res.status !== 412 && res.status !== 409) {
				throw refused("PUT", res.status);
			}
			const there = await stored(key);
			if (!there) {
				throw refused("PUT", res.status);
			}
			if (there.sha256 !== meta.sha256) {
				return "taken";
			}
			return there.owner === meta.owner ? "own" : "same";
		},
		async removeOwn(key, owner) {
			if (owner === "" || (await stored(key))?.owner !== owner) {
				return false;
			}
			const res = await request("DELETE", key);
			if (!(res.ok || res.status === 404)) {
				throw refused("DELETE", res.status);
			}
			return true;
		},
	};
}

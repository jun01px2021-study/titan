// Shared harness of the picture upload HTTP suites
// (routes/media-uploads*.routes.test.ts): the real app with a media bucket
// kept in memory (or none, or one that refuses writes), signed-in users of
// any role, a request helper that sends Origin and Idempotency-Key like the
// web client, and helpers that fill the caps or a rate limit window.
// Test-only; never imported by the app.
import { afterAll, beforeAll, beforeEach, expect } from "bun:test";
import { randomUUID } from "node:crypto";

import {
	MEDIA_UPLOAD_ATTEMPT_FIELD,
	MEDIA_UPLOAD_FIELD,
	MEDIA_UPLOADS_PATH,
	type MediaUpload,
} from "@hype/contracts/media-uploads";
import { mediaUploadSchema } from "@hype/contracts/media-uploads-schemas";

import type { UploadStorage } from "../../../lib/upload-storage";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../../testing/db";
import { setTestEnv } from "../../../testing/test-env";

setTestEnv({ DATABASE_URL: SERVER_TEST_DB_URL, JOBS_ENABLED: "false" });

export const db = await import("@hype/db");
const { createApp } = await import("../../../app");
const { auth } = await import("../../../services");
const { ENV } = await import("../../../env.server");
const { sessionUserFactory } = await import("../../../testing/session-users");
const { MEDIA_UPLOAD_RATE_LIMITS } = await import(
	"../../../routes/media-uploads"
);
const storage = await import("../storage");
const space = await import("../space");

export type SessionUser = import("../../../testing/session-users").SessionUser;

export const app = createApp();
export const ORIGIN = new URL(ENV.BETTER_AUTH_URL).origin;
/** The public address of the test bucket. */
export const PUBLIC_URL = "https://media.example.test";

const newUser = sessionUserFactory(
	{ auth, secret: ENV.BETTER_AUTH_SECRET },
	// This suite's own block of Steam ids.
	{ steamIdBase: 76_561_198_560_000_000n }
);

/** A signed-in player, or staff with `role`. */
export const makeUser = (role = "user"): Promise<SessionUser> => newUser(role);

export interface StoredObject {
	bytes: Uint8Array;
	contentType: string;
}

/** The objects in the test bucket, by key. */
export const objects = new Map<string, StoredObject>();
/** When true the bucket refuses every write, as an outage would. */
export const failures: { put: boolean } = { put: false };

const memoryStorage: UploadStorage = {
	delete: async (key) => {
		await Promise.resolve();
		objects.delete(key);
	},
	get: async (key) => {
		await Promise.resolve();
		const found = objects.get(key);
		return found ? new Uint8Array(found.bytes) : null;
	},
	put: async (key, bytes, { contentType }) => {
		await Promise.resolve();
		if (failures.put) {
			throw new Error("bucket unavailable");
		}
		objects.set(key, { bytes: new Uint8Array(bytes), contentType });
	},
};

/** Room for every picture of the suites that are not about the limit. */
const PLENTY = 1_000_000_000;

/** The limit for all pictures together, in bytes (null = none set). */
export const setCap = (bytes: number | null): void =>
	space.setUploadsCap(bytes);

/** Uploads set up (true, the default) or not configured at all (false). */
export function setUploadsSetUp(on: boolean): void {
	storage.setMediaBucket(
		on
			? {
					publicUrl: (key) => storage.publicUrlOf(PUBLIC_URL, key),
					storage: memoryStorage,
				}
			: null
	);
}

export interface CallOptions {
	/** A multipart body, as the web client sends the picture. */
	form?: FormData;
	/** Extra request headers (these win). */
	headers?: Record<string, string>;
	/** null sends no Idempotency-Key; a string sends that one. */
	key?: string | null;
	/** false sends no Origin, as a cross-site form post would. */
	origin?: boolean;
}

/** A request to /api/media/uploads + `path`. */
export async function call(
	method: string,
	path: string,
	user: SessionUser | null = null,
	{ form, headers: extra = {}, key, origin = true }: CallOptions = {}
): Promise<Response> {
	const headers: Record<string, string> = {};
	if (origin) {
		headers.origin = ORIGIN;
	}
	if (user) {
		headers.cookie = user.cookie;
	}
	const idem = key === undefined && method !== "GET" ? randomUUID() : key;
	if (idem) {
		headers["idempotency-key"] = idem;
	}
	return await app.request(`${MEDIA_UPLOADS_PATH}${path}`, {
		body: form,
		headers: { ...headers, ...extra },
		method,
	});
}

/** A form with `bytes` in the file field, under a name and type the client chose. */
export function pictureForm(
	bytes: Uint8Array,
	{
		attempt,
		name = "holiday.png",
		type = "image/png",
	}: { attempt?: string; name?: string; type?: string } = {}
): FormData {
	const form = new FormData();
	if (attempt) {
		form.append(MEDIA_UPLOAD_ATTEMPT_FIELD, attempt);
	}
	form.append(MEDIA_UPLOAD_FIELD, new File([bytes], name, { type }));
	return form;
}

/** POST `bytes` as `user`. */
export const upload = (
	user: SessionUser | null,
	bytes: Uint8Array,
	options: CallOptions & {
		attempt?: string;
		name?: string;
		type?: string;
	} = {}
): Promise<Response> =>
	call("POST", "", user, { ...options, form: pictureForm(bytes, options) });

/** Uploads `bytes` for `user` and answers the contract-checked body. */
export async function uploaded(
	user: SessionUser,
	bytes: Uint8Array,
	attempt?: string
): Promise<MediaUpload> {
	const res = await upload(user, bytes, { attempt });
	if (res.status !== 201) {
		throw new Error(`expected 201, got ${res.status}: ${await res.text()}`);
	}
	return mediaUploadSchema.parse(await res.json());
}

/** DELETE the upload `id` as `user`. */
export const remove = (
	user: SessionUser | null,
	id: string
): Promise<Response> => call("DELETE", `/${id}`, user);

/** The bucket key of a stored upload, read from its public address. */
export const keyOf = (picture: MediaUpload): string =>
	picture.url.slice(PUBLIC_URL.length + 1);

interface ErrorBody {
	error: { code: string; message: string };
}

/** Asserts an error answer's status and code; answers its message. */
export async function expectError(
	res: Response,
	status: number,
	code: string
): Promise<string> {
	const { error } = (await res.json()) as ErrorBody;
	expect([res.status, error.code]).toEqual([status, code]);
	return error.message;
}

/**
 * Records `count` uploads of `user` made `ageMs` ago, as earlier uploads
 * would have (for the hourly and daily caps).
 */
export async function pastUploads(
	user: SessionUser,
	count: number,
	ageMs: number,
	{ removed = false } = {}
): Promise<void> {
	const createdAt = new Date(Date.now() - ageMs);
	const owner = new db.mongoose.Types.ObjectId(user.id);
	await db.MediaUploadModel.collection.insertMany(
		Array.from({ length: count }, () => ({
			_id: new db.mongoose.Types.ObjectId(),
			animated: false,
			bytes: 100,
			createdAt,
			height: 10,
			key: `uploads/${randomUUID().replaceAll("-", "")}.webp`,
			type: "image/webp",
			userId: owner,
			width: 10,
			...(removed ? { removedAt: createdAt, removedBy: owner } : {}),
		}))
	);
}

/**
 * Uses up `user`'s whole window of one of the route's limits, so the next
 * request of that bucket answers 429 RATE_LIMITED.
 */
export async function exhaustLimit(
	name: keyof typeof MEDIA_UPLOAD_RATE_LIMITS,
	user: SessionUser
): Promise<void> {
	const { key, max, windowMs } = MEDIA_UPLOAD_RATE_LIMITS[name];
	await db.RateLimitModel.updateOne(
		{ key: `${key}:u:${user.id}` },
		{ $set: { count: max, resetAt: new Date(Date.now() + windowMs) } },
		{ upsert: true }
	);
}

/** Marks the user banned, as staff do. */
export async function ban(user: SessionUser): Promise<void> {
	await db.UserModel.updateOne({ _id: user.id }, { $set: { banned: true } });
}

/** Database hooks and a fresh, working bucket before every test. */
export function registerMediaUploadSuite(): void {
	beforeAll(async () => {
		await resetTestDatabase();
	}, 60_000);

	beforeEach(() => {
		objects.clear();
		failures.put = false;
		setUploadsSetUp(true);
		setCap(PLENTY);
	});

	afterAll(async () => {
		setUploadsSetUp(false);
		setCap(null);
		await clearTestDatabase();
		await db.mongoose.disconnect();
	}, 60_000);
}

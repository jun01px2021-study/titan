// HTTP checks of POST /api/media/uploads and GET /status: what is stored and
// under which name and address, the type read from the bytes, the size
// limits, the hourly and daily caps per account, the request rate limit, a
// bucket that fails, and the "not set up" answer without a bucket.
import { describe, expect, test } from "bun:test";

import {
	MEDIA_UPLOAD_ERROR_CODES as CODES,
	MEDIA_UPLOAD_LIMITS as LIMITS,
	MEDIA_UPLOAD_FIELD,
} from "@hype/contracts/media-uploads";
import { mediaUploadStatusSchema } from "@hype/contracts/media-uploads-schemas";

import { gif } from "../services/media/testing/animations";
import {
	ban,
	call,
	db,
	exhaustLimit,
	expectError,
	failures,
	keyOf,
	makeUser,
	objects,
	PUBLIC_URL,
	pastUploads,
	registerMediaUploadSuite,
	remove,
	setUploadsSetUp,
	upload,
	uploaded,
} from "../services/media/testing/kit";
import {
	asText,
	NOT_PICTURES,
	PLANTED,
	png,
	pngSized,
} from "../services/page-background/testing/pictures";

registerMediaUploadSuite();

const HOUR_MS = 3_600_000;
/** An object name made of 128 random bits and the stored type's ending. */
const KEY_RE = /^uploads\/[a-f0-9]{32}\.(webp|gif)$/;

describe("GET /status", () => {
	test("set up: enabled, with the limits", async () => {
		const res = await call("GET", "/status");
		expect(res.status).toBe(200);
		expect(mediaUploadStatusSchema.parse(await res.json())).toEqual({
			enabled: true,
			limits: {
				animatedBytes: LIMITS.animatedBytes,
				perDay: LIMITS.perDay,
				perHour: LIMITS.perHour,
				stillBytes: LIMITS.stillBytes,
			},
		});
	});

	test("no bucket: enabled false, and POST and DELETE answer 503", async () => {
		setUploadsSetUp(false);
		const status = await (await call("GET", "/status")).json();
		expect(status).toMatchObject({ enabled: false });
		const user = await makeUser();
		const message = await expectError(
			await upload(user, png(16, 16)),
			503,
			CODES.notSetUp
		);
		expect(message).toContain("not set up");
		await expectError(
			await call("DELETE", `/${"a".repeat(32)}`, user),
			503,
			CODES.notSetUp
		);
		expect(await db.MediaUploadModel.countDocuments({ userId: user.id })).toBe(
			0
		);
	});
});

describe("POST stores the picture", () => {
	test("a PNG: 201, a WebP in the bucket, its public address, a row", async () => {
		const user = await makeUser();
		const body = await uploaded(user, png(320, 180, { metadata: true }));
		expect(body).toMatchObject({
			animated: false,
			height: 180,
			type: "image/webp",
			width: 320,
		});
		const key = keyOf(body);
		expect(body.url).toBe(`${PUBLIC_URL}/${key}`);
		expect(key).toMatch(KEY_RE);
		expect(key).toBe(`uploads/${body.id}.webp`);
		const object = objects.get(key);
		expect(object?.contentType).toBe("image/webp");
		expect(object?.bytes.length).toBe(body.bytes);
		expect(asText(object?.bytes ?? new Uint8Array())).not.toContain(PLANTED);
		const row = await db.MediaUploadModel.findOne({ key }).lean();
		expect(row).toMatchObject({ key, type: "image/webp" });
		expect(String(row?.userId)).toBe(user.id);
	});

	test("an animated GIF is kept: 201, a .gif", async () => {
		const user = await makeUser();
		const body = await uploaded(user, gif(32, 32, { frames: 2 }));
		expect([body.type, body.animated]).toEqual(["image/gif", true]);
		expect(keyOf(body)).toBe(`uploads/${body.id}.gif`);
		expect(objects.get(keyOf(body))?.contentType).toBe("image/gif");
	});

	test("the same picture twice: two names with nothing in common", async () => {
		const user = await makeUser();
		const first = await uploaded(user, png(16, 16));
		const second = await uploaded(user, png(16, 16));
		// A counter or a clock would give the same start.
		expect(first.id.slice(0, 8)).not.toBe(second.id.slice(0, 8));
		const row = await db.MediaUploadModel.findOne({
			key: keyOf(first),
		}).lean();
		expect(first.url).not.toContain(String(row?._id));
		expect(first.url).not.toContain(user.id);
	});

	test("the type is read from the bytes, not the name or declared type", async () => {
		const user = await makeUser();
		const res = await upload(user, png(16, 16), {
			name: "funny.gif",
			type: "image/gif",
		});
		expect(res.status).toBe(201);
		expect(await res.json()).toMatchObject({ type: "image/webp" });
		await expectError(
			await upload(user, NOT_PICTURES[0]?.bytes ?? new Uint8Array(), {
				name: "cat.png",
				type: "image/png",
			}),
			415,
			CODES.notAPicture
		);
	});
});

describe("the same try sent again", () => {
	test("is the picture already there: one file, one row, one of the share", async () => {
		const user = await makeUser();
		const attempt = crypto.randomUUID();
		await pastUploads(user, LIMITS.perHour - 1, 60_000);
		const first = await uploaded(user, png(16, 16), attempt);
		// The hour's share is used up, and a repeat takes nothing of it.
		expect(await uploaded(user, png(16, 16), attempt)).toEqual(first);
		expect(objects.size).toBe(1);
		expect(await db.MediaUploadModel.countDocuments({ userId: user.id })).toBe(
			LIMITS.perHour
		);
	});

	test("the same file in another try is its own picture, and stays when the first goes", async () => {
		const user = await makeUser();
		const first = await uploaded(user, png(16, 16), crypto.randomUUID());
		const second = await uploaded(user, png(16, 16), crypto.randomUUID());
		expect(second.id).not.toBe(first.id);
		await remove(user, first.id);
		expect(objects.has(keyOf(second))).toBe(true);
	});

	test("another player's try or a removed picture is a new one", async () => {
		const user = await makeUser();
		const attempt = crypto.randomUUID();
		const first = await uploaded(user, png(16, 16), attempt);
		const theirs = await uploaded(await makeUser(), png(16, 16), attempt);
		await remove(user, first.id);
		const again = await uploaded(user, png(16, 16), attempt);
		expect(new Set([first.id, theirs.id, again.id]).size).toBe(3);
		expect(objects.has(keyOf(again))).toBe(true);
	});

	test("after a bucket that failed it is stored", async () => {
		const user = await makeUser();
		const attempt = crypto.randomUUID();
		failures.put = true;
		await expectError(
			await upload(user, png(16, 16), { attempt }),
			502,
			CODES.storageFailed
		);
		failures.put = false;
		const picture = await uploaded(user, png(16, 16), attempt);
		expect(objects.has(keyOf(picture))).toBe(true);
	});
});

describe("what is refused", () => {
	test("signed out: 401; cross-site: 403 CSRF; banned: 403", async () => {
		await expectError(await upload(null, png(16, 16)), 401, "UNAUTHORIZED");
		const user = await makeUser();
		await expectError(
			await upload(user, png(16, 16), { origin: false }),
			403,
			"CSRF"
		);
		await ban(user);
		await expectError(await upload(user, png(16, 16)), 403, "BANNED");
		expect(objects.size).toBe(0);
	});

	test("an SVG, whatever it is called: 415", async () => {
		const user = await makeUser();
		const svg = new TextEncoder().encode(
			'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
		);
		for (const type of ["image/svg+xml", "image/png"]) {
			// biome-ignore lint/performance/noAwaitInLoops: one case at a time
			await expectError(
				await upload(user, svg, { name: "logo.png", type }),
				415,
				CODES.notAPicture
			);
		}
		expect(objects.size).toBe(0);
	});

	test("a file over 8 MB: 413 with the picture's code", async () => {
		const user = await makeUser();
		await expectError(
			await upload(user, pngSized(LIMITS.stillBytes + 1)),
			413,
			CODES.tooLarge
		);
	});

	test("a body over the route's limit: 413 before it is read", async () => {
		const user = await makeUser();
		await expectError(
			await upload(user, pngSized(LIMITS.bodyBytes + 1)),
			413,
			"PAYLOAD_TOO_LARGE"
		);
	});

	test("an animation over 5 MB: 413", async () => {
		const user = await makeUser();
		await expectError(
			await upload(user, gif(8, 8, { padding: LIMITS.animatedBytes })),
			413,
			CODES.tooLarge
		);
	});

	test("no file in the field: 400", async () => {
		const user = await makeUser();
		const form = new FormData();
		form.append(MEDIA_UPLOAD_FIELD, "not a file");
		await expectError(
			await call("POST", "", user, { form }),
			400,
			"VALIDATION_ERROR"
		);
	});

	test("the bucket fails: 502, nothing recorded", async () => {
		const user = await makeUser();
		failures.put = true;
		await expectError(
			await upload(user, png(16, 16)),
			502,
			CODES.storageFailed
		);
		expect(await db.MediaUploadModel.countDocuments({ userId: user.id })).toBe(
			0
		);
	});
});

describe("caps per account", () => {
	test(`${LIMITS.perHour} in the last hour: 429, another account is not held`, async () => {
		const user = await makeUser();
		await pastUploads(user, LIMITS.perHour - 1, 60_000);
		expect((await upload(user, png(16, 16))).status).toBe(201);
		await expectError(await upload(user, png(16, 16)), 429, CODES.hourlyCap);
		const other = await makeUser();
		expect((await upload(other, png(16, 16))).status).toBe(201);
	});

	test("sent at the same time: never more than the limit", async () => {
		const user = await makeUser();
		await pastUploads(user, LIMITS.perHour - 2, 60_000);
		const answers = await Promise.all(
			Array.from({ length: 6 }, () => upload(user, png(16, 16)))
		);
		const stored = answers.filter((res) => res.status === 201).length;
		expect(stored).toBeLessThanOrEqual(2);
		expect(answers.filter((res) => res.status === 429)).toHaveLength(
			6 - stored
		);
		expect(objects.size).toBe(stored);
		expect(await db.MediaUploadModel.countDocuments({ userId: user.id })).toBe(
			LIMITS.perHour - 2 + stored
		);
	});

	test("removed pictures still count", async () => {
		const user = await makeUser();
		await pastUploads(user, LIMITS.perHour, 60_000, { removed: true });
		await expectError(await upload(user, png(16, 16)), 429, CODES.hourlyCap);
	});

	test(`${LIMITS.perDay} in the last day: 429, older ones do not count`, async () => {
		const user = await makeUser();
		await pastUploads(user, LIMITS.perDay, 25 * HOUR_MS);
		expect((await upload(user, png(16, 16))).status).toBe(201);
		await pastUploads(user, LIMITS.perDay - 1, 2 * HOUR_MS);
		await expectError(await upload(user, png(16, 16)), 429, CODES.dailyCap);
	});

	test("the request rate limit: 429 RATE_LIMITED with Retry-After", async () => {
		const user = await makeUser();
		await exhaustLimit("upload", user);
		const res = await upload(user, png(16, 16));
		expect(res.headers.get("retry-after")).toBeTruthy();
		await expectError(res, 429, "RATE_LIMITED");
	});
});

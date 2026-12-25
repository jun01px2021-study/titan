// HTTP tests of videos for the photo wall (/api/gallery/submissions/videos,
// #1141): sending one in parts and taking it up again, what is refused, who
// may watch it while it waits, staff's answer, and the clean-ups.
import { describe, expect, test } from "bun:test";

import { GALLERY_SUBMISSION_ERROR_CODES as SHOT_CODES } from "@hype/contracts/gallery-submissions";
import {
	galleryDecisionSchema,
	gallerySubmissionSchema,
	gallerySubmissionsOpenSchema,
} from "@hype/contracts/gallery-submissions-schemas";
import {
	GALLERY_VIDEO_ERROR_CODES as CODES,
	GALLERY_VIDEO_FIELDS as FIELDS,
	GALLERY_VIDEO_LIMITS as LIMITS,
	videoPartCount,
} from "@hype/contracts/gallery-videos";
import { galleryVideoUploadSchema } from "@hype/contracts/gallery-videos-schemas";

import {
	accept,
	call,
	db,
	expectError,
	failures,
	inbox,
	makeUser,
	media,
	newShot,
	PUBLIC_URL,
	pending,
	registerSubmissionSuite,
	reject,
	type SessionUser,
	setOpen,
	setVideos,
} from "../services/gallery/testing/kit";
import { mp4 } from "../services/gallery/testing/mp4";
import { openUploads } from "../services/gallery/testing/video-store";

const { eraseAccount } = await import("../services/core/account-data/delete");
const { sweepVideoUploads } = await import("../services/gallery/videos-upload");

registerSubmissionSuite();

type Bytes = Uint8Array<ArrayBuffer>;
const PART = LIMITS.partBytes;
const HOUR_MS = 3_600_000;
/** Two parts, the second one small. */
const twoParts = () => mp4({ size: PART + 1000 });

const start = (user: SessionUser | null, size: number, fileName = "clip.mp4") =>
	call("POST", "/videos", user, {
		json: { fileName, modified: 1_760_000_000_000, size },
	});

const upload = async (res: Response) => {
	expect(res.status).toBe(200);
	return galleryVideoUploadSchema.parse(await res.json());
};

/** Part `part` of `file`, or `bytes` in its place. */
const sendPart = (
	user: SessionUser | null,
	id: string,
	part: number,
	file: Bytes,
	bytes: Bytes = file.slice((part - 1) * PART, part * PART)
) =>
	call("POST", `/videos/part?upload=${id}&part=${part}`, user, {
		bytes,
		headers: { "content-type": "application/octet-stream" },
	});

function finish(
	user: SessionUser | null,
	id: string,
	still: Bytes = newShot()
) {
	const form = new FormData();
	form.set(FIELDS.upload, id);
	form.set(FIELDS.file, new File([still], "still.png", { type: "image/png" }));
	form.set(FIELDS.own, "true");
	form.set(FIELDS.year, String(new Date().getUTCFullYear()));
	form.set(FIELDS.caption, "Last second cap");
	return call("POST", "/videos/finish", user, { form });
}

/** Starts an upload and sends every part of `file`. */
async function sendParts(user: SessionUser, file: Bytes): Promise<string> {
	const { id } = await upload(await start(user, file.length));
	for (let part = 1; part <= videoPartCount(file.length); part += 1) {
		// biome-ignore lint/performance/noAwaitInLoops: one part after the other
		await upload(await sendPart(user, id, part, file));
	}
	return id;
}

async function sendVideo(user: SessionUser, file: Bytes = mp4()) {
	const res = await finish(user, await sendParts(user, file));
	expect(res.status).toBe(201);
	return gallerySubmissionSchema.parse(await res.json());
}

const watch = (user: SessionUser | null, id: string, range?: string) =>
	call("GET", `/${id}/video`, user, range ? { headers: { range } } : {});

describe("whether videos are taken", () => {
	const status = async () =>
		gallerySubmissionsOpenSchema.parse(
			await (await call("GET", "/status")).json()
		);

	test("not without the buckets, and screenshots go on", async () => {
		const user = await makeUser();
		setVideos(false);
		expect(await status()).toMatchObject({ open: true, videos: false });
		await expectError(await start(user, 2000), 503, CODES.closed);
	});

	test("not while the whole form is closed", async () => {
		setOpen(false);
		expect(await status()).toMatchObject({ open: false, videos: false });
	});
});

describe("sending one", () => {
	test("in parts, then it waits for staff in private", async () => {
		const user = await makeUser();
		const file = twoParts();
		const sent = await sendVideo(user, file);
		expect(sent).toMatchObject({
			caption: "Last second cap",
			status: "pending",
			video: { bytes: file.length, seconds: 65 },
		});
		expect(pending.get(`submissions/${sent.id}.mp4`)).toEqual(file);
		expect(pending.has(`submissions/${sent.id}.webp`)).toBe(true);
		expect(media.size).toBe(0);
		expect(openUploads.size).toBe(0);
	});

	test("the same file goes on where it stopped", async () => {
		const user = await makeUser();
		const file = twoParts();
		const first = await upload(await start(user, file.length));
		expect(first.got).toEqual([]);
		await upload(await sendPart(user, first.id, 2, file));
		expect(await upload(await start(user, file.length))).toEqual({
			got: [2],
			id: first.id,
		});
		await expectError(await finish(user, first.id), 409, CODES.incomplete);
		// Sent twice, a part counts once.
		await upload(await sendPart(user, first.id, 1, file));
		const again = await upload(await sendPart(user, first.id, 1, file));
		expect(again.got).toEqual([1, 2]);
		expect((await finish(user, first.id)).status).toBe(201);
	});

	test("another file takes the place of the open one", async () => {
		const user = await makeUser();
		const first = await upload(await start(user, 2000));
		const second = await upload(await start(user, 2000, "other.mp4"));
		expect(second.id).not.toBe(first.id);
		expect(openUploads.size).toBe(1);
		await expectError(
			await sendPart(user, first.id, 1, mp4()),
			404,
			CODES.uploadGone
		);
	});

	test("a finish whose answer got lost answers the same one", async () => {
		const user = await makeUser();
		const sent = await sendVideo(user);
		const res = await finish(user, sent.id);
		expect(res.status).toBe(201);
		expect(gallerySubmissionSchema.parse(await res.json()).id).toBe(sent.id);
	});

	test("an outage at the end can be tried again", async () => {
		const user = await makeUser();
		const id = await sendParts(user, mp4());
		failures.pending = true;
		expect((await finish(user, id)).status).toBe(500);
		failures.pending = false;
		expect((await finish(user, id)).status).toBe(201);
	});
});

describe("what is refused", () => {
	test("signed out, over 1 GB, and a banned player", async () => {
		const [user, mod] = await Promise.all([makeUser(), makeUser("mod")]);
		await expectError(await start(null, 2000), 401, "UNAUTHORIZED");
		await expectError(
			await start(user, LIMITS.uploadBytes + 1),
			413,
			CODES.tooLarge
		);
		const ban = await call("PUT", `/admin/bans/${user.id}`, mod, {
			json: { reason: "spam" },
		});
		expect(ban.ok).toBe(true);
		await expectError(await start(user, 2000), 403, SHOT_CODES.banned);
	});

	test("a part of another size than the start said", async () => {
		const user = await makeUser();
		const file = twoParts();
		const { id } = await upload(await start(user, file.length));
		const tries: [part: number, bytes: Bytes][] = [
			[1, file.slice(0, PART - 1)],
			[2, file.slice(0, 1001)],
			[3, file.slice(0, 10)],
		];
		for (const [part, bytes] of tries) {
			// biome-ignore lint/performance/noAwaitInLoops: one try after another
			const res = await sendPart(user, id, part, file, bytes);
			await expectError(res, 400, CODES.partSize);
		}
	});

	test("somebody else's upload", async () => {
		const [user, stranger] = await Promise.all([makeUser(), makeUser()]);
		const file = mp4();
		const { id } = await upload(await start(user, file.length));
		await expectError(
			await sendPart(stranger, id, 1, file),
			404,
			CODES.uploadGone
		);
		await expectError(await finish(stranger, id), 404, CODES.uploadGone);
		expect((await call("DELETE", `/videos/${id}`, stranger)).status).toBe(200);
		expect((await sendPart(user, id, 1, file)).status).toBe(200);
	});

	test("a file that is no mp4, at its first part", async () => {
		const user = await makeUser();
		const { id } = await upload(await start(user, 2000));
		await expectError(
			await sendPart(user, id, 1, new Uint8Array(2000)),
			415,
			CODES.notAVideo
		);
		expect(openUploads.size).toBe(0);
	});

	test("an mp4 with sound only, at the end; nothing of it stays", async () => {
		const user = await makeUser();
		const id = await sendParts(user, mp4({ handler: "soun" }));
		await expectError(await finish(user, id), 415, CODES.notAVideo);
		expect(pending.size).toBe(0);
		await expectError(await finish(user, id), 404, CODES.uploadGone);
	});

	test("the same video a second time", async () => {
		const user = await makeUser();
		const file = mp4();
		await sendVideo(user, file);
		const id = await sendParts(user, file);
		await expectError(await finish(user, id), 409, CODES.duplicate);
	});
});

describe("watching one that waits", () => {
	test("its uploader and staff, nobody else", async () => {
		const [user, stranger, mod] = await Promise.all([
			makeUser(),
			makeUser(),
			makeUser("mod"),
		]);
		const file = mp4();
		const { id, video } = await sendVideo(user, file);
		expect(video?.url).toBe(`/api/gallery/submissions/${id}/video`);
		await expectError(await watch(null, id), 401, "UNAUTHORIZED");
		await expectError(await watch(stranger, id), 404, SHOT_CODES.notFound);
		for (const viewer of [user, mod]) {
			// biome-ignore lint/performance/noAwaitInLoops: one after the other
			const res = await watch(viewer, id);
			expect(res.status).toBe(200);
			expect(res.headers.get("content-type")).toBe("video/mp4");
			expect(res.headers.get("cache-control")).toBe("private, no-store");
			expect(new Uint8Array(await res.arrayBuffer())).toEqual(file);
		}
	});

	test("in ranges, a piece of at most 4 MB at a time", async () => {
		const user = await makeUser();
		const file = twoParts();
		const { id } = await sendVideo(user, file);
		const small = await watch(user, id, "bytes=10-19");
		expect(small.status).toBe(206);
		expect(small.headers.get("content-range")).toBe(
			`bytes 10-19/${file.length}`
		);
		expect(new Uint8Array(await small.arrayBuffer())).toEqual(
			file.slice(10, 20)
		);
		const open = await watch(user, id, "bytes=0-");
		expect((await open.arrayBuffer()).byteLength).toBe(4 * 1024 * 1024);
		await expectError(
			await watch(user, id, `bytes=${file.length}-`),
			416,
			CODES.range
		);
	});
});

describe("staff's answer", () => {
	test("accepted: public with its still, and the waiting files go", async () => {
		const [user, mod] = await Promise.all([makeUser(), makeUser("mod")]);
		const file = mp4();
		const { id } = await sendVideo(user, file);
		const res = await accept(mod, id);
		expect(res.status).toBe(200);
		const { submission } = galleryDecisionSchema.parse(await res.json());
		const key = submission.galleryKey as string;
		expect(media.get(`gallery/weare/video/${key}.mp4`)).toEqual(file);
		expect(pending.size).toBe(0);
		const wall = (await (
			await call("GET", "/api/gallery/weare?limit=60")
		).json()) as { images: { id: string; video?: object }[] };
		expect(wall.images.find((image) => image.id === key)?.video).toEqual({
			bytes: file.length,
			seconds: 65,
		});
		const there = await watch(user, id);
		expect(there.status).toBe(302);
		expect(there.headers.get("location")).toBe(
			`${PUBLIC_URL}/gallery/weare/video/${key}.mp4`
		);
		expect((await inbox(user)).at(-1)).toStartWith("Video accepted");
	});

	test("an outage while accepting leaves it waiting", async () => {
		const [user, mod] = await Promise.all([makeUser(), makeUser("mod")]);
		const { id } = await sendVideo(user);
		failures.media = true;
		expect((await accept(mod, id)).ok).toBe(false);
		failures.media = false;
		expect(pending.has(`submissions/${id}.mp4`)).toBe(true);
		expect((await accept(mod, id)).status).toBe(200);
	});

	test("the bucket dropped its file after a week: 410, reject still works", async () => {
		const [user, mod] = await Promise.all([makeUser(), makeUser("mod")]);
		const { id } = await sendVideo(user);
		pending.delete(`submissions/${id}.mp4`);
		await expectError(await watch(mod, id), 404, SHOT_CODES.notFound);
		await expectError(await accept(mod, id), 410, SHOT_CODES.fileGone);
		expect(media.size).toBe(0);
		expect((await reject(mod, id)).status).toBe(200);
	});

	test("rejected: its files are deleted, nothing is public", async () => {
		const [user, mod] = await Promise.all([makeUser(), makeUser("mod")]);
		const { id } = await sendVideo(user);
		expect((await reject(mod, id)).status).toBe(200);
		expect(pending.size).toBe(0);
		expect(media.size).toBe(0);
		await expectError(await watch(mod, id), 404, SHOT_CODES.notFound);
		expect((await inbox(user)).at(-1)).toStartWith("Video not accepted");
	});
});

describe("cleaning up", () => {
	test("the player stops their upload, or deletes a waiting one", async () => {
		const user = await makeUser();
		const file = mp4();
		const { id } = await upload(await start(user, file.length));
		await upload(await sendPart(user, id, 1, file));
		expect((await call("DELETE", `/videos/${id}`, user)).status).toBe(200);
		expect(openUploads.size).toBe(0);
		// Stopped already: fine as well.
		expect((await call("DELETE", `/videos/${id}`, user)).status).toBe(200);
		const sent = await sendVideo(user);
		expect((await call("DELETE", `/${sent.id}`, user)).ok).toBe(true);
		expect(pending.size).toBe(0);
	});

	test("an upload nobody touched for a day goes, a newer one stays", async () => {
		const [old, fresh] = await Promise.all([makeUser(), makeUser()]);
		await db.GalleryVideoUploadModel.deleteMany({});
		const left = await upload(await start(old, 2000));
		const kept = await upload(await start(fresh, 2000));
		await db.GalleryVideoUploadModel.updateOne(
			{ _id: left.id },
			{ $set: { touchedAt: new Date(Date.now() - 25 * HOUR_MS) } }
		);
		expect(await sweepVideoUploads()).toEqual({ dropped: 1, failed: 0 });
		expect(openUploads.size).toBe(1);
		const rows = await db.GalleryVideoUploadModel.find().lean();
		expect(rows.map((row) => String(row._id))).toEqual([kept.id]);
	});

	test("account deletion takes the upload and what waits", async () => {
		const user = await makeUser();
		await sendVideo(user);
		await upload(await start(user, 2000));
		const userId = new db.mongoose.Types.ObjectId(user.id);
		const tally = await eraseAccount({ steamId: user.steamId, userId });
		expect(tally.failed).toEqual([]);
		expect(pending.size).toBe(0);
		expect(openUploads.size).toBe(0);
		expect(await db.GalleryVideoUploadModel.countDocuments({ userId })).toBe(0);
	});
});

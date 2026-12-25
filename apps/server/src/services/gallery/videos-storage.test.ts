// What the video store asks the two buckets (./videos-storage.ts).
import { describe, expect, test } from "bun:test";

import { pendingVideoKey, videoStoreFromEnv } from "./videos-storage";

const ENDPOINT = "https://s3.example.test";
const env = {
	MEDIA_PUBLIC_URL: "https://media.example.test",
	MEDIA_S3_ACCESS_KEY_ID: "id",
	MEDIA_S3_BUCKET: "public-media",
	MEDIA_S3_ENDPOINT: ENDPOINT,
	MEDIA_S3_PENDING_BUCKET: "private-pending",
	MEDIA_S3_SECRET_ACCESS_KEY: "secret",
};
const KEY = pendingVideoKey("abc");

/** The store over buckets that answer `reply`, and what they were asked. */
function store(reply: () => Response) {
	const calls: { headers: Record<string, string>; line: string }[] = [];
	const videos = videoStoreFromEnv(env, async (url, init) => {
		await Promise.resolve();
		calls.push({
			headers: init.headers as Record<string, string>,
			line: `${init.method} ${url.slice(ENDPOINT.length)}`,
		});
		return reply();
	});
	if (!videos) {
		throw new Error("the settings are complete");
	}
	return { calls, videos };
}

test("no videos without a private bucket", () => {
	expect(videoStoreFromEnv({ ...env, MEDIA_S3_PENDING_BUCKET: "" })).toBeNull();
	expect(
		videoStoreFromEnv({ ...env, MEDIA_S3_PENDING_BUCKET: "public-media" })
	).toBeNull();
});

describe("the private bucket", () => {
	test("keeps a part and answers its tag", async () => {
		const { calls, videos } = store(
			() => new Response("", { headers: { etag: '"t"' } })
		);
		expect(await videos.putPart(KEY, "u/1", 2, new Uint8Array([1]))).toBe(
			'"t"'
		);
		expect(calls[0]?.line).toBe(
			"PUT /private-pending/submissions/abc.mp4?partNumber=2&uploadId=u%2F1"
		);
	});

	test("says when the upload is gone, and throws on an outage", async () => {
		const gone = store(() => new Response("", { status: 404 }));
		expect(
			await gone.videos.putPart(KEY, "u", 1, new Uint8Array([1]))
		).toBeNull();
		expect(await gone.videos.size(KEY)).toBeNull();
		expect(await gone.videos.read(KEY, 0, 9)).toBeNull();
		await gone.videos.remove(KEY);
		const down = store(() => new Response("", { status: 500 }));
		await expect(
			down.videos.putPart(KEY, "u", 1, new Uint8Array([1]))
		).rejects.toThrow("part 1 answered 500");
		await expect(down.videos.size(KEY)).rejects.toThrow();
		await expect(down.videos.remove(KEY)).rejects.toThrow();
	});

	test("reads a range, and takes nothing but that range", async () => {
		const range = store(() => new Response("abc", { status: 206 }));
		expect((await range.videos.read(KEY, 5, 7))?.length).toBe(3);
		expect(range.calls[0]?.headers.range).toBe("bytes=5-7");
		const whole = store(() => new Response("everything", { status: 200 }));
		await expect(whole.videos.read(KEY, 5, 7)).rejects.toThrow("a range");
	});
});

describe("accepting", () => {
	test("the public bucket copies it, as an mp4", async () => {
		const { calls, videos } = store(() => new Response("<Copied/>"));
		await videos.publish(KEY, "gallery/weare/video/a.mp4");
		expect(calls[0]?.line).toBe("PUT /public-media/gallery/weare/video/a.mp4");
		expect(calls[0]?.headers).toMatchObject({
			"content-type": "video/mp4",
			"x-amz-copy-source": "/private-pending/submissions/abc.mp4",
		});
	});

	test("a copy that failed inside a 200 answer is an error", async () => {
		const { videos } = store(
			() => new Response("<Error><Code>X</Code></Error>")
		);
		await expect(videos.publish(KEY, "gallery/a.mp4")).rejects.toThrow(
			"the copy"
		);
	});
});

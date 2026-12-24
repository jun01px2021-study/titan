import { describe, expect, test } from "bun:test";

import { multipartBucket } from "./multipart-bucket";

const CONFIG = {
	accessKeyId: "key",
	bucket: "maps",
	endpoint: "https://store.example",
	secretAccessKey: "secret",
};
const META = { contentType: "application/x-bzip2", owner: "me", sha256: "ab" };

interface Seen {
	body: string;
	headers: Record<string, string>;
	method: string;
	url: string;
}

/** A store that answers with `reply` and remembers what it was sent. */
function store(reply: (seen: Seen) => Response) {
	const calls: Seen[] = [];
	const bucket = multipartBucket(CONFIG, async (url, init) => {
		const seen = {
			body: await new Response(init.body).text(),
			headers: init.headers as Record<string, string>,
			method: init.method ?? "",
			url: url.slice("https://store.example/maps/".length),
		};
		calls.push(seen);
		return reply(seen);
	});
	return { bucket, calls };
}

async function* parts(...texts: string[]) {
	for (const text of texts) {
		// biome-ignore lint/performance/noAwaitInLoops: one part after the other
		await Promise.resolve();
		yield new TextEncoder().encode(text);
	}
}

const started = () => new Response("<X><UploadId>u/1</UploadId></X>");

describe("putParts", () => {
	test("starts, sends every part and finishes with their tags", async () => {
		const { bucket, calls } = store(({ method, url }) => {
			if (url.endsWith("?uploads=")) {
				return started();
			}
			return method === "PUT"
				? new Response("", { headers: { etag: `"${url.length}"` } })
				: new Response("<Done/>");
		});
		await bucket.putParts("a/b.bz2", parts("one", "two"), META);
		expect(calls.map(({ method, url }) => `${method} ${url}`)).toEqual([
			"POST a/b.bz2?uploads=",
			"PUT a/b.bz2?partNumber=1&uploadId=u%2F1",
			"PUT a/b.bz2?partNumber=2&uploadId=u%2F1",
			"POST a/b.bz2?uploadId=u%2F1",
		]);
		expect(calls[0]?.headers["x-amz-meta-src-sha256"]).toBe("ab");
		expect(calls.slice(1, 3).map((call) => call.body)).toEqual(["one", "two"]);
		expect(calls[3]?.body).toContain("<PartNumber>2</PartNumber>");
	});

	test("a part that fails ends the upload", async () => {
		const { bucket, calls } = store(({ method }) =>
			method === "POST" ? started() : new Response("", { status: 500 })
		);
		await expect(bucket.putParts("a", parts("one"), META)).rejects.toThrow(
			"part 1 answered 500"
		);
		expect(calls.at(-1)?.method).toBe("DELETE");
	});

	test("an error inside a 200 answer is an error", async () => {
		const { bucket } = store(({ method, url }) => {
			if (method === "PUT") {
				return new Response("", { headers: { etag: '"1"' } });
			}
			return url.endsWith("?uploads=")
				? started()
				: new Response("<Error><Code>InternalError</Code></Error>");
		});
		await expect(bucket.putParts("a", parts("one"), META)).rejects.toThrow(
			"finishing the upload"
		);
	});
});

describe("copyToFree", () => {
	test("asks for a free name", async () => {
		const { bucket, calls } = store(() => new Response("<Copied/>"));
		expect(await bucket.copyToFree("staging/a", "tf/a")).toBe(true);
		expect(calls[0]?.url).toBe("tf/a");
		expect(calls[0]?.headers).toMatchObject({
			"cf-copy-destination-if-none-match": "*",
			"x-amz-copy-source": "/maps/staging/a",
		});
	});

	test("says when the name is taken", async () => {
		const { bucket } = store(() => new Response("", { status: 412 }));
		expect(await bucket.copyToFree("staging/a", "tf/a")).toBe(false);
	});
});

test("find tells none, a file and a file that does not say what it is", async () => {
	const replies = [
		new Response("", { status: 404 }),
		new Response("", { headers: { "x-amz-meta-src-sha256": "cd" } }),
		new Response(""),
	];
	const { bucket } = store(() => replies.shift() as Response);
	expect(await bucket.find("a")).toBeNull();
	expect(await bucket.find("a")).toEqual({ sha256: "cd" });
	expect(await bucket.find("a")).toEqual({ sha256: "" });
});

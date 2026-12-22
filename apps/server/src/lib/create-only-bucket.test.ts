// The add-only bucket (lib/create-only-bucket.ts) against a store in memory
// that answers like R2: a PUT with `If-None-Match: *` never replaces.
import { describe, expect, test } from "bun:test";

import { createOnlyBucket, parseBucketUrl } from "./create-only-bucket";

const CONFIG = {
	accessKeyId: "key",
	bucket: "files",
	endpoint: "https://s3.example.com",
	secretAccessKey: "secret",
};
const FILE = new Uint8Array([1, 2, 3]);
const meta = (owner: string, sha256 = "a".repeat(64)) => ({
	contentType: "audio/mpeg",
	owner,
	sha256,
});

function store() {
	const objects = new Map<string, Headers>();
	const calls: { headers: Headers; method: string; path: string }[] = [];
	const send = (url: string, init: RequestInit): Promise<Response> => {
		const path = new URL(url).pathname;
		const headers = new Headers(init.headers);
		const method = init.method ?? "GET";
		calls.push({ headers, method, path });
		const there = objects.get(path);
		if (method === "PUT") {
			if (there && headers.get("if-none-match") === "*") {
				return Promise.resolve(new Response(null, { status: 412 }));
			}
			objects.set(path, headers);
			return Promise.resolve(new Response(null));
		}
		if (method === "DELETE") {
			objects.delete(path);
			return Promise.resolve(new Response(null, { status: 204 }));
		}
		return Promise.resolve(
			there
				? new Response(null, { headers: there })
				: new Response(null, { status: 404 })
		);
	};
	return { bucket: createOnlyBucket(CONFIG, send), calls, objects };
}

describe("putNew", () => {
	test("stores a new object, signed and create-only", async () => {
		const { bucket, calls, objects } = store();
		expect(await bucket.putNew("tf/a.mp3", FILE, meta("me"))).toBe("created");
		expect([...objects.keys()]).toEqual(["/files/tf/a.mp3"]);
		expect(calls[0]?.headers.get("if-none-match")).toBe("*");
		expect(calls[0]?.headers.get("authorization")).toStartWith(
			"AWS4-HMAC-SHA256 "
		);
	});

	test("never replaces: tells its own, the same and another file apart", async () => {
		const { bucket, objects } = store();
		await bucket.putNew("a", FILE, meta("me"));
		const first = objects.get("/files/a");
		expect(await bucket.putNew("a", FILE, meta("me"))).toBe("own");
		expect(await bucket.putNew("a", FILE, meta("you"))).toBe("same");
		expect(await bucket.putNew("a", FILE, meta("me", "b".repeat(64)))).toBe(
			"taken"
		);
		expect(objects.get("/files/a")).toBe(first as Headers);
	});
});

describe("removeOwn", () => {
	test("deletes only what this owner stored", async () => {
		const { bucket, objects } = store();
		await bucket.putNew("a", FILE, meta("me"));
		expect(await bucket.removeOwn("a", "you")).toBe(false);
		expect(await bucket.removeOwn("a", "")).toBe(false);
		expect(objects.size).toBe(1);
		expect(await bucket.removeOwn("a", "me")).toBe(true);
		expect(await bucket.removeOwn("a", "me")).toBe(false);
		expect(objects.size).toBe(0);
	});

	test("an object without an owner stays", async () => {
		const { bucket, calls, objects } = store();
		objects.set("/files/a", new Headers());
		expect(await bucket.removeOwn("a", "me")).toBe(false);
		expect(calls.some((call) => call.method === "DELETE")).toBe(false);
	});
});

describe("parseBucketUrl", () => {
	test("reads key, secret, host and bucket", () => {
		expect(
			parseBucketUrl("X", "https://key:s%2Fcret@s3.example.com/files")
		).toEqual({ ...CONFIG, secretAccessKey: "s/cret" });
	});

	test("empty is not set; a bad one throws without its value", () => {
		expect(parseBucketUrl("X", undefined)).toBeNull();
		expect(parseBucketUrl("X", " ")).toBeNull();
		expect(() => parseBucketUrl("X", "https://hidden.example.com")).toThrow(
			"X is not https://<key id>"
		);
	});
});

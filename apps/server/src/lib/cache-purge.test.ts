// Deleting a picture also clears Cloudflare's copies (./cache-purge.ts),
// against a Cloudflare and a bucket in memory.
import { describe, expect, test } from "bun:test";

import { setTestEnv } from "../testing/test-env";

setTestEnv({ JOBS_ENABLED: "false" });

const { cachePurgeFromEnv, purgeOnDelete } = await import("./cache-purge");

const ZONE = "0123456789abcdef0123456789abcdef";
const URL_OF_PICTURE = "https://media.example.test/looks/a/red-wall.webp";
const env = {
	BETTER_AUTH_URL: "https://hype.example.test/api/auth",
	CLOUDFLARE_CACHE_PURGE_TOKEN: "token",
	CLOUDFLARE_ZONE_ID: ZONE,
	CORS_ORIGIN: "https://example.test",
};

/** A Cloudflare that gives `answers` in turn and keeps what it was asked. */
function cloudflare(...answers: { status: number; success: boolean }[]) {
	const calls: { body: unknown; token: string | null; url: string }[] = [];
	const send = async (url: string, init: RequestInit) => {
		await Promise.resolve();
		calls.push({
			body: JSON.parse(String(init.body)),
			token: new Headers(init.headers).get("authorization"),
			url,
		});
		const { status, success } = answers[calls.length - 1] ?? {
			status: 200,
			success: true,
		};
		return Response.json({ success }, { status });
	};
	return { calls, send };
}

describe("cachePurgeFromEnv", () => {
	test("no token, no zone or a zone that is no id: off", () => {
		expect(cachePurgeFromEnv({})).toBeNull();
		expect(
			cachePurgeFromEnv({ ...env, CLOUDFLARE_CACHE_PURGE_TOKEN: " " })
		).toBeNull();
		expect(
			cachePurgeFromEnv({ ...env, CLOUDFLARE_ZONE_ID: "titan.tf" })
		).toBeNull();
	});

	test("clears the plain address and the copy of each of our sites", async () => {
		const { calls, send } = cloudflare();
		await cachePurgeFromEnv(env, send)?.(URL_OF_PICTURE);
		expect(calls).toEqual([
			{
				body: {
					files: [
						URL_OF_PICTURE,
						{
							headers: { Origin: "https://example.test" },
							url: URL_OF_PICTURE,
						},
						{
							headers: { Origin: "https://hype.example.test" },
							url: URL_OF_PICTURE,
						},
					],
				},
				token: "Bearer token",
				url: `https://api.cloudflare.com/client/v4/zones/${ZONE}/purge_cache`,
			},
		]);
	});

	test("tries once more after a failure, then gives up without throwing", async () => {
		const once = cloudflare({ status: 500, success: false });
		await cachePurgeFromEnv(env, once.send)?.(URL_OF_PICTURE);
		expect(once.calls).toHaveLength(2);

		const refused = { status: 403, success: false };
		const never = cloudflare(refused, refused, refused);
		await cachePurgeFromEnv(env, never.send)?.(URL_OF_PICTURE);
		expect(never.calls).toHaveLength(2);
	});
});

describe("purgeOnDelete", () => {
	const bucket = (steps: string[], fails = false) => ({
		delete: async (key: string) => {
			await Promise.resolve();
			if (fails) {
				throw new Error("bucket unavailable");
			}
			steps.push(`delete ${key}`);
		},
		get: async () => await Promise.resolve(null),
		put: async () => {
			await Promise.resolve();
		},
	});
	const purgeInto = (steps: string[]) => async (url: string) => {
		await Promise.resolve();
		steps.push(`purge ${url}`);
	};
	const publicUrl = (key: string) => `https://media.example.test/${key}`;

	test("the file goes first, then its copies", async () => {
		const steps: string[] = [];
		await purgeOnDelete(bucket(steps), publicUrl, purgeInto(steps)).delete(
			"uploads/a.webp"
		);
		expect(steps).toEqual([
			"delete uploads/a.webp",
			"purge https://media.example.test/uploads/a.webp",
		]);
	});

	test("a file that could not be deleted is not purged", async () => {
		const steps: string[] = [];
		await expect(
			purgeOnDelete(bucket(steps, true), publicUrl, purgeInto(steps)).delete(
				"uploads/a.webp"
			)
		).rejects.toThrow("bucket unavailable");
		expect(steps).toEqual([]);
	});
});

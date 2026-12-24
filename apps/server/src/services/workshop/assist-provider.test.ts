// The model call of "Write it for me" (#1176): its settings and its time limit.

import { describe, expect, test } from "bun:test";
import { serve, sleep } from "bun";

import { setTestEnv } from "../../testing/test-env";

setTestEnv({ JOBS_ENABLED: "false" });

const { askModel, assistConfig } = await import("./assist-provider");

const ALL = {
	WORKSHOP_ASSIST_API_KEY: " test-key-not-real ",
	WORKSHOP_ASSIST_MODEL: "test-model",
	WORKSHOP_ASSIST_URL: "http://127.0.0.1:1/v1/messages",
};

describe("assistConfig", () => {
	test("on with all three", () => {
		expect(assistConfig(ALL)).toEqual({
			apiKey: "test-key-not-real",
			model: "test-model",
			url: "http://127.0.0.1:1/v1/messages",
		});
	});

	test("off when one is missing or blank", () => {
		expect(assistConfig({})).toBeNull();
		for (const name of Object.keys(ALL)) {
			expect(assistConfig({ ...ALL, [name]: " " })).toBeNull();
		}
	});
});

describe("askModel", () => {
	const ASK = { schema: {}, system: "rules", user: '"idea"' };

	test("gives up at the time limit", async () => {
		const slow = serve({
			fetch: async () => {
				await sleep(2000);
				return Response.json({});
			},
			hostname: "127.0.0.1",
			port: 0,
		});
		try {
			const config = {
				apiKey: "test-key-not-real",
				model: "test-model",
				url: `http://127.0.0.1:${slow.port}/`,
			};
			await expect(askModel(config, ASK, 50)).rejects.toMatchObject({
				code: "ASSIST_TIMEOUT",
				status: 503,
			});
		} finally {
			slow.stop(true);
		}
	});

	test("does not follow a redirect with the key", async () => {
		const elsewhere: string[] = [];
		const server = serve({
			fetch: (request) => {
				if (new URL(request.url).pathname === "/away") {
					elsewhere.push(request.url);
				}
				return new Response(null, {
					headers: { location: "/away" },
					status: 307,
				});
			},
			hostname: "127.0.0.1",
			port: 0,
		});
		try {
			const config = {
				apiKey: "test-key-not-real",
				model: "test-model",
				url: `http://127.0.0.1:${server.port}/`,
			};
			await expect(askModel(config, ASK)).rejects.toMatchObject({
				code: "ASSIST_UNAVAILABLE",
			});
			expect(elsewhere).toEqual([]);
		} finally {
			server.stop(true);
		}
	});
});

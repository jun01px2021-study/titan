import { describe, expect, test } from "bun:test";

import { setTestEnv } from "../../testing/test-env";

setTestEnv({ JOBS_ENABLED: "false" });

const { gifConfigFromEnv } = await import("./gifs");

describe("gifConfigFromEnv", () => {
	test("on with a key", () => {
		expect(gifConfigFromEnv({ KLIPY_API_KEY: " test-key " })).toEqual({
			enabled: true,
			key: "test-key",
		});
	});

	test("off without one", () => {
		for (const env of [{}, { KLIPY_API_KEY: "" }, { KLIPY_API_KEY: "  " }]) {
			expect(gifConfigFromEnv(env)).toEqual({ enabled: false, key: null });
		}
	});
});

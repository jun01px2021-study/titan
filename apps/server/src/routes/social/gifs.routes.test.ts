// HTTP checks of /api/social/gifs (#239): signed in only, off without a key,
// and no shared cache keeps the answer.
import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { GIFS_PATH } from "@hype/contracts/gifs";
import { gifConfigSchema } from "@hype/contracts/gifs-schemas";

import {
	app,
	makeUser,
	ORIGIN,
	registerMediaUploadSuite,
	type SessionUser,
} from "../../services/media/testing/kit";

const { setGifConfig } = await import("../../services/social/gifs");

registerMediaUploadSuite();

const KEY = "route-test-key";

const get = async (user: SessionUser | null = null) =>
	await app.request(GIFS_PATH, {
		headers: { origin: ORIGIN, ...(user ? { cookie: user.cookie } : {}) },
	});

beforeEach(() => {
	setGifConfig({ enabled: true, key: KEY });
});
afterAll(() => {
	setGifConfig(undefined);
});

describe("/api/social/gifs", () => {
	test("signed out: no key", async () => {
		const res = await get();
		expect(res.status).toBe(401);
		expect(await res.text()).not.toContain(KEY);
	});

	test("a signed-in player gets the key, in no shared cache", async () => {
		const res = await get(await makeUser());
		expect(res.status).toBe(200);
		expect(res.headers.get("cache-control")).toContain("private");
		expect(gifConfigSchema.parse(await res.json())).toEqual({
			enabled: true,
			key: KEY,
		});
	});

	test("without a key it says GIFs are off", async () => {
		setGifConfig({ enabled: false, key: null });
		const res = await get(await makeUser());
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ enabled: false, key: null });
	});
});

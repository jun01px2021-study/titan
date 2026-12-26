// A read under a slow or missing database answers in time (lib/read-deadline.ts).
// The same against a real MongoDB without a primary: src/chaos/outage.test.ts.
import { describe, expect, test } from "bun:test";
import { ProfileModel } from "@hype/db";
import { sleep } from "bun";
import { Hono } from "hono";

import { type AppEnv, onError } from "./http";
import {
	beforeDeadline,
	hasDeadline,
	readDeadline,
	withQueryLimit,
} from "./read-deadline";

const never = () => new Promise<never>(() => undefined);
const LIMITS = { databaseMs: 10, queryMs: 1000, readMs: 40 };

function buildApp() {
	const app = new Hono<AppEnv>();
	app.use("/api/*", readDeadline({ ...LIMITS, databaseMs: 1000 }));
	app.get("/api/quick", (c) => c.json({ ok: true }));
	app.get("/api/stuck", never);
	app.post("/api/stuck", async (c) => {
		await sleep(LIMITS.readMs * 2);
		return c.json({ ok: true });
	});
	app.onError(onError);
	return app;
}

describe("a read that takes too long", () => {
	test("is answered 503 READ_TIMEOUT with a time to try again", async () => {
		const res = await buildApp().request("/api/stuck");
		expect(res.status).toBe(503);
		expect(res.headers.get("Retry-After")).toBe("5");
		expect(((await res.json()) as { error: { code: string } }).error.code).toBe(
			"READ_TIMEOUT"
		);
	});

	test("a quick read and a slow write are left alone", async () => {
		const app = buildApp();
		expect((await app.request("/api/quick")).status).toBe(200);
		expect((await app.request("/api/stuck", { method: "POST" })).status).toBe(
			200
		);
	});
});

describe("beforeDeadline", () => {
	test("a database that is down is told apart, and sooner", async () => {
		await expect(beforeDeadline(never, LIMITS, () => true)).rejects.toThrow(
			"cannot be reached"
		);
		await expect(beforeDeadline(never, LIMITS, () => false)).rejects.toThrow(
			"too long"
		);
	});

	test("passes an answer and an error through", async () => {
		const down = () => true;
		expect(
			await beforeDeadline(() => Promise.resolve("answer"), LIMITS, down)
		).toBe("answer");
		await expect(
			beforeDeadline(() => Promise.reject(new Error("boom")), LIMITS, down)
		).rejects.toThrow("boom");
	});
});

describe("hasDeadline", () => {
	test("reads only, never a call that is held open on purpose", () => {
		expect(hasDeadline("GET", "/api/market/listings/mine")).toBe(true);
		expect(hasDeadline("HEAD", "/api/servers")).toBe(true);
		expect(hasDeadline("GET", "/api/game/v1/admin/servers")).toBe(true);
		expect(hasDeadline("POST", "/api/market/listings")).toBe(false);
		expect(hasDeadline("GET", "/api/auth/steam/callback")).toBe(false);
		expect(hasDeadline("GET", "/api/game/v1/rcon")).toBe(false);
		expect(hasDeadline("GET", "/api/seo/sitemap/items")).toBe(false);
	});
});

describe("withQueryLimit", () => {
	// Never sent: `exec` sets the option before it fails on the operation.
	const optionsAfterRun = (ms: number | null, own?: number) => {
		const query = ProfileModel.find({ name: "nobody" });
		query.pre(() => {
			throw new Error("not sent");
		});
		if (own !== undefined) {
			query.maxTimeMS(own);
		}
		const run = () => query.exec().catch(() => undefined);
		const done = ms === null ? run() : withQueryLimit(ms, run);
		return done.then(() => query.getOptions().maxTimeMS);
	};

	test("limits a read, keeps the read's own limit", async () => {
		expect(await optionsAfterRun(1234)).toBe(1234);
		expect(await optionsAfterRun(1234, 50)).toBe(50);
	});

	test("work outside a request has no limit", async () => {
		expect(await optionsAfterRun(null)).toBeUndefined();
	});
});

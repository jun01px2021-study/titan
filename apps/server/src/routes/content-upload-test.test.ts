// The launcher's upload test (POST /api/content/upload-test, #1928) through the
// real app: anyone may send a piece, it is counted and forgotten, and neither a
// larger body, a seventh test in ten minutes nor another website gets through.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";

import { clearTestDatabase, resetTestDatabase } from "../testing/db";
import { loadTestApp } from "../testing/test-app";

const { app, authEnv } = await loadTestApp({
	CLIENT_IP_HEADER: "x-real-ip",
});
const { mongoose } = await import("@hype/db");

/** One piece, as src-tauri/src/upload_test.rs sends it. */
const PIECE = 256 * 1024;
/** Six tests of 17 pieces, as the route allows one address in ten minutes. */
const ALLOWED = 6 * 17;

const send = (bytes: number, headers: Record<string, string> = {}) =>
	app.request("/api/content/upload-test", {
		body: new Uint8Array(bytes),
		headers: { origin: authEnv.origin, "x-real-ip": "10.28.0.1", ...headers },
		method: "POST",
	});

beforeAll(async () => {
	await resetTestDatabase();
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

describe("POST /api/content/upload-test", () => {
	test("counts the bytes of a piece, without a login", async () => {
		const res = await send(PIECE);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ bytes: PIECE });
	});

	test("a larger body is refused by the length it names", async () => {
		const length = { "content-length": String(PIECE + 1) };
		expect((await send(PIECE + 1, length)).status).toBe(413);
	});

	test("a larger body that names no length is refused while it is read", async () => {
		expect((await send(PIECE + 1)).status).toBe(413);
	});

	test("one address gets six tests in ten minutes, another its own", async () => {
		const busy = { "x-real-ip": "10.28.0.2" };
		for (let piece = 0; piece < ALLOWED; piece += 1) {
			// biome-ignore lint/performance/noAwaitInLoops: one after another, so the count is exact
			expect((await send(1, busy)).status).toBe(200);
		}
		expect((await send(1, busy)).status).toBe(429);
		expect((await send(1, { "x-real-ip": "10.28.0.3" })).status).toBe(200);
	});

	test("another website can't make a player's browser upload", async () => {
		expect((await send(10, { origin: "https://evil.example" })).status).toBe(
			403
		);
	});
});

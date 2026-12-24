// "Write it for me" without its settings (#1176): off, and it says so.
import { afterAll, beforeAll, expect, test } from "bun:test";

import { clearTestDatabase } from "../../testing/db";
import { call, db, makeUser } from "../../testing/workshop-designer";

const { mongoose, RateLimitModel } = db;
const PATH = "/designer/assist";
const ASSIST_KEYS = /^workshop\.assist/;

beforeAll(async () => {
	await mongoose.connection.asPromise();
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

test("no key: the page gets enabled false, a request a plain message", async () => {
	expect((await call("GET", PATH, null)).body).toEqual({ enabled: false });
	const { body, code, status } = await call<{ error: { message: string } }>(
		"POST",
		PATH,
		await makeUser(),
		{ kind: "title", prompt: "a title about rockets" }
	);
	expect([status, code]).toEqual([503, "ASSIST_OFF"]);
	expect(body.error.message).toContain("turned off");
	// Off does not use up a try.
	expect(await RateLimitModel.countDocuments({ key: ASSIST_KEYS })).toBe(0);
});

// Who may put a bonus on the safe, and what the route takes (#382). What the
// bonus does is tested in services/casino/safe-bonus.test.ts.
import {
	afterAll,
	beforeAll,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import { SAFE_BONUS_MAX } from "@hype/contracts/casino";
import { mongoose, SafeModel } from "@hype/db";
import { Hono } from "hono";

import type { AppEnv } from "../lib/http";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
const { onError } = await import("../lib/http");
const { ensureActiveSafe } = await import("../services/casino/safe");
const { safeAdminRoutes } = await import("./casino-safe-admin");

setDefaultTimeout(60_000);

const USER = String(new mongoose.Types.ObjectId());
const app = new Hono<AppEnv>();
app.use(async (c, next) => {
	const role = c.req.header("x-test-role");
	c.set(
		"user",
		(role
			? { id: USER, name: "Tester", role }
			: null) as unknown as AppEnv["Variables"]["user"]
	);
	c.set(
		"profile",
		(role
			? { steamId: "76561198000000009" }
			: null) as unknown as AppEnv["Variables"]["profile"]
	);
	await next();
});
app.route("/safe", safeAdminRoutes);
app.onError(onError);

const setBonus = async (role: string | null, body: object) =>
	await app.request("/safe/bonus", {
		body: JSON.stringify(body),
		headers: {
			"content-type": "application/json",
			"idempotency-key": crypto.randomUUID(),
			...(role ? { "x-test-role": role } : {}),
		},
		method: "POST",
	});

beforeAll(async () => {
	if (mongoose.connection.readyState !== 1) {
		await mongoose.connect(SERVER_TEST_DB_URL);
	}
	await resetTestDatabase();
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

describe("POST /api/casino/admin/safe/bonus", () => {
	test("only admins, with a reason and within the limit", async () => {
		const safe = await ensureActiveSafe();
		const body = {
			bonus: 500_000,
			reason: "Weekend",
			safeId: String(safe._id),
		};
		const bonus = async () =>
			(await SafeModel.findById(safe._id).lean())?.bonus;

		expect((await setBonus(null, body)).status).toBe(401);
		for (const role of ["user", "mod"]) {
			// biome-ignore lint/performance/noAwaitInLoops: one role after the other
			expect((await setBonus(role, body)).status).toBe(403);
		}
		for (const bad of [
			{ ...body, bonus: -100 },
			{ ...body, bonus: 150 },
			{ ...body, bonus: SAFE_BONUS_MAX + 100 },
			{ ...body, reason: " " },
			{ ...body, safeId: "current" },
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one body after the other
			expect((await setBonus("admin", bad)).status).toBe(400);
		}
		expect(await bonus()).toBe(0);

		const saved = await setBonus("admin", body);
		expect(saved.status).toBe(200);
		expect(await saved.json()).toEqual({
			bonus: 500_000,
			safeNumber: safe.number,
		});
		expect(await bonus()).toBe(500_000);

		const ended = await setBonus("admin", { ...body, safeId: USER });
		expect(ended.status).toBe(409);
	});
});

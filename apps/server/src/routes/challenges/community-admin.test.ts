// Who may see and change the weekly community goal (#1284). The rules are
// tested in services/challenges/community-goal-admin.test.ts.
import {
	afterAll,
	beforeAll,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import { CommunityChallengeModel, mongoose } from "@hype/db";
import { Hono } from "hono";

import type { AppEnv } from "../../lib/http";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
const { onError } = await import("../../lib/http");
const { communityAdminRoutes } = await import("./community-admin");

setDefaultTimeout(60_000);

const USER = String(new mongoose.Types.ObjectId());
const app = new Hono<AppEnv>();
app.use(async (c, next) => {
	c.set("user", {
		id: USER,
		name: "Tester",
		role: c.req.header("x-test-role") ?? "user",
	} as unknown as NonNullable<AppEnv["Variables"]["user"]>);
	c.set("profile", null);
	await next();
});
app.route("/goal", communityAdminRoutes);
app.onError(onError);

const send = (
	method: "GET" | "PUT",
	path: string,
	role: string,
	body?: object
) =>
	app.request(`/goal${path}`, {
		body: body ? JSON.stringify(body) : undefined,
		headers: {
			"content-type": "application/json",
			"idempotency-key": crypto.randomUUID(),
			"x-test-role": role,
		},
		method,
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

describe("/api/challenges/community/admin", () => {
	test("is for admins only", async () => {
		const contract = await CommunityChallengeModel.create({
			name: "Damage Tanks",
			points: 1000,
		});
		const path = `/pool/${contract._id}`;
		const body = { fixedGoal: 500, reason: "Testing", sharePercent: null };
		for (const role of ["user", "mod"]) {
			// biome-ignore lint/performance/noAwaitInLoops: one role after the other
			expect((await send("GET", "", role)).status).toBe(403);
			expect((await send("PUT", path, role, body)).status).toBe(403);
		}
		const saved = await send("PUT", path, "admin", body);
		expect(saved.status).toBe(200);
		expect(await saved.json()).toMatchObject({
			pool: [{ fixedGoal: 500, name: "Damage Tanks" }],
		});
	});

	test("a bonus outside the limits is refused (#335)", async () => {
		const contract = await CommunityChallengeModel.create({
			name: "Win waves",
			points: 1000,
		});
		const path = `/pool/${contract._id}/bonus`;
		const put = (role: string, bonus: object | null) =>
			send("PUT", path, role, { bonus, reason: "Testing" });
		const good = { hours: 24, kind: "xp", strength: 100 };
		expect((await put("mod", good)).status).toBe(403);
		for (const bad of [
			{ ...good, strength: 201 },
			{ ...good, strength: 0 },
			{ ...good, hours: 73 },
			{ ...good, hours: 0.5 },
			{ ...good, kind: "drops", strength: 4 },
			{ ...good, kind: "credits" },
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one bonus after the other
			expect((await put("admin", bad)).status).toBe(400);
		}
		expect((await put("admin", good)).status).toBe(200);
		const saved = await CommunityChallengeModel.findById(contract._id).lean();
		expect(saved?.bonus).toEqual(good);
		expect((await put("admin", null)).status).toBe(200);
	});

	test("refuses a goal without a reason or below 1", async () => {
		const put = (body: object) => send("PUT", "/week", "admin", body);
		expect((await put({ goal: 5 })).status).toBe(400);
		expect((await put({ goal: 0, reason: "Testing" })).status).toBe(400);
	});
});

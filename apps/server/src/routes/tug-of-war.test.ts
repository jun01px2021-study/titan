// Who may see and change Black vs White (#380). The rules are tested in
// services/tug-of-war/tug-of-war.test.ts.
import {
	afterAll,
	beforeAll,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import type { TugAdmin } from "@hype/contracts/tug-of-war";
import {
	ChallengeCategoryModel,
	ChallengeModel,
	ChallengeSetModel,
	mongoose,
} from "@hype/db";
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
const { tugOfWarRoutes } = await import("./tug-of-war");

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
app.route("/tug", tugOfWarRoutes);
app.onError(onError);

const send = (
	method: "GET" | "POST",
	path: string,
	role: string | null,
	body?: object
) =>
	app.request(`/tug${path}`, {
		body: body ? JSON.stringify(body) : undefined,
		headers: {
			"content-type": "application/json",
			"idempotency-key": crypto.randomUUID(),
			...(role ? { "x-test-role": role } : {}),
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

const inHours = (hours: number) =>
	new Date(Date.now() + hours * 3_600_000).toISOString();

async function startBody() {
	const category = await ChallengeCategoryModel.create({
		enabled: true,
		name: "Community events",
	});
	const set = await ChallengeSetModel.create({
		categoryId: category._id,
		name: "Winners' campaign",
	});
	await ChallengeModel.create({ name: "Win", points: 1, setId: set._id });
	return {
		endsAt: inHours(24),
		name: "Winter pull",
		pullXp: 5000,
		rewardDays: 7,
		rewardSetId: String(set._id),
	};
}

describe("/api/tug-of-war", () => {
	test("says so when nothing runs, to anyone", async () => {
		const res = await send("GET", "", null);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ event: null, past: [], viewer: null });
	});

	test("only admins start, end and call off an event", async () => {
		const body = await startBody();
		const stop = { eventId: USER, reason: "Testing" };
		for (const role of ["user", "mod"]) {
			// biome-ignore lint/performance/noAwaitInLoops: one role after the other
			expect((await send("GET", "/admin", role)).status).toBe(403);
			expect((await send("POST", "/admin/start", role, body)).status).toBe(403);
			expect((await send("POST", "/admin/end", role, stop)).status).toBe(403);
			expect((await send("POST", "/admin/cancel", role, stop)).status).toBe(
				403
			);
		}
		for (const bad of [
			{ ...body, endsAt: inHours(0.01) },
			{ ...body, endsAt: inHours(24 * 40) },
			{ ...body, pullXp: 1 },
			{ ...body, rewardDays: 0 },
			{ ...body, name: " " },
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one body after the other
			expect((await send("POST", "/admin/start", "admin", bad)).status).toBe(
				400
			);
		}
		const started = await send("POST", "/admin/start", "admin", body);
		expect(started.status).toBe(200);
		const eventId = ((await started.json()) as TugAdmin).events[0]?.id;

		const pick = (role: string | null, side: string) =>
			send("POST", "/side", role, { eventId, side });
		expect((await pick(null, "black")).status).toBe(401);
		expect((await pick("user", "grey")).status).toBe(400);
		const picked = await pick("user", "black");
		expect(picked.status).toBe(200);
		expect(await picked.json()).toMatchObject({
			event: { id: eventId, phase: "live" },
			viewer: { side: "black", xp: 0 },
		});
		expect((await pick("user", "black")).status).toBe(200);
		expect((await pick("user", "white")).status).toBe(409);

		const cancelled = await send("POST", "/admin/cancel", "admin", {
			eventId,
			reason: "Testing",
		});
		expect(await cancelled.json()).toMatchObject({
			events: [{ status: "cancelled" }],
		});
		expect((await pick("user", "black")).status).toBe(409);
	});
});

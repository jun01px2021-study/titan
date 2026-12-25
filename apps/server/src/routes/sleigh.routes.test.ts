// HTTP checks of /api/sleigh: sign-in gates, validated bodies, a run's start
// and finish (a repeated finish counts once), the closed season, and the
// leaderboard, which is open to everyone. The rules are in the service tests.
import {
	afterEach,
	beforeEach,
	describe,
	expect,
	setSystemTime,
	test,
} from "bun:test";

import { IDEMPOTENT_REPLAY_HEADER } from "@hype/contracts/idempotency";
import type {
	SleighFinishResult,
	SleighLeaderboard,
	SleighRunView,
} from "@hype/contracts/sleigh";
import { flyRun } from "@hype/contracts/sleigh-pilot";
import { mongoose, SleighBestModel, SleighRunModel } from "@hype/db";
import { Hono } from "hono";

import type { AppEnv } from "../lib/http";
import {
	makeUser,
	type Oid,
	setupTestDb,
	testDbUrl,
} from "../services/commerce/test-helpers";

// The server modules connect to DATABASE_URL on import.
process.env.DATABASE_URL = testDbUrl("routes");
process.env.JOBS_ENABLED = "false";
const { onError } = await import("../lib/http");
const { sleighRoutes } = await import("./sleigh");

setupTestDb("sleigh-routes");
beforeEach(async () => {
	await Promise.all([
		SleighRunModel.deleteMany({}),
		SleighBestModel.deleteMany({}),
	]);
});

const DECEMBER = new Date("2026-12-25T10:00:00Z");
beforeEach(() => {
	setSystemTime(DECEMBER);
});
afterEach(() => {
	setSystemTime();
});

const app = new Hono<AppEnv>();
app.use(async (c, next) => {
	const id = c.req.header("x-test-user");
	c.set(
		"user",
		id
			? ({ id, role: "user" } as unknown as NonNullable<
					AppEnv["Variables"]["user"]
				>)
			: null
	);
	// onError writes a 500 to the request's log.
	const log = { error: () => undefined, warn: () => undefined };
	c.set("log", log as unknown as AppEnv["Variables"]["log"]);
	await next();
});
app.route("/api/sleigh", sleighRoutes);
app.onError(onError);

function call(
	method: "GET" | "POST",
	path: string,
	user: Oid | null,
	body?: unknown,
	key: string = crypto.randomUUID()
) {
	const headers: Record<string, string> = {
		"content-type": "application/json",
	};
	if (user) {
		headers["x-test-user"] = String(user);
	}
	if (method === "POST") {
		headers["idempotency-key"] = key;
	}
	return app.request(`/api/sleigh${path}`, {
		body: body === undefined ? undefined : JSON.stringify(body),
		headers,
		method,
	});
}

const codeOf = async (res: Response) =>
	((await res.json()) as { error: { code: string } }).error.code;

/** Starts a free run that began `ms` ago. */
async function startRun(user: Oid, ms: number) {
	const res = await call("POST", "/runs", user, { mode: "free" });
	expect(res.status).toBe(201);
	const run = (await res.json()) as SleighRunView;
	await SleighRunModel.collection.updateOne(
		{ _id: new mongoose.Types.ObjectId(run.id) },
		{ $set: { startedAt: new Date(Date.now() - ms) } }
	);
	return run;
}

const TEN_MINUTES = 600_000;
const NONE = { steers: [], throws: [], ticks: 0 };

describe("sign-in and validation", () => {
	test("a run needs a session; the board does not", async () => {
		const id = new mongoose.Types.ObjectId().toHexString();
		const start = await call("POST", "/runs", null, { mode: "free" });
		expect(start.status).toBe(401);
		const finish = await call("POST", `/runs/${id}/finish`, null, NONE);
		expect(finish.status).toBe(401);
		const board = await call("GET", "/leaderboard", null);
		expect(board.status).toBe(200);
		expect((await board.json()) as SleighLeaderboard).toMatchObject({
			champions: [],
			closesAt: "2027-01-01T00:00:00.000Z",
			open: true,
			season: { me: null, rows: [] },
			today: { me: null, rows: [] },
			year: 2026,
			years: [2026],
		});
	});

	test("numbers that are no moves are refused", async () => {
		const u = await makeUser();
		const run = await startRun(u, TEN_MINUTES);
		for (const bad of [
			{ ...NONE, steers: [0.5, 1, 1] },
			{ ...NONE, throws: ["present"] },
			{ ...NONE, ticks: 1_000_000 },
			{ ...NONE, ticks: -1 },
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one request at a time (rate limits, readable failures)
			const res = await call("POST", `/runs/${run.id}/finish`, u, bad);
			expect(res.status).toBe(400);
		}
	});

	test("a body past the size limit is refused before it is read", async () => {
		const u = await makeUser();
		const run = await startRun(u, TEN_MINUTES);
		const res = await call("POST", `/runs/${run.id}/finish`, u, {
			...NONE,
			pad: "x".repeat(140 * 1024),
		});
		expect(res.status).toBe(413);
	});
});

describe("a run", () => {
	test("the replay decides, and a repeated finish counts once", async () => {
		const u = await makeUser();
		const run = await startRun(u, TEN_MINUTES);
		const { game, moves } = flyRun(run.seed);
		const key = crypto.randomUUID();
		// A claimed score in the body is ignored.
		const body = { ...moves, score: 9_999_999 };
		const path = `/runs/${run.id}/finish`;
		const first = await call("POST", path, u, body, key);
		expect(first.status).toBe(200);
		const result = (await first.json()) as SleighFinishResult;
		expect(result).toMatchObject({ newBest: true, score: game.score });

		const again = await call("POST", path, u, body, key);
		expect(again.headers.get(IDEMPOTENT_REPLAY_HEADER)).toBe("true");
		expect(await again.json()).toEqual(result);
		const fresh = await call("POST", path, u, body);
		expect(fresh.status).toBe(409);
		expect(await codeOf(fresh)).toBe("SLEIGH_RUN_FINISHED");

		const board = (await (
			await call("GET", "/leaderboard", u)
		).json()) as SleighLeaderboard;
		expect(board.season.me).toMatchObject({ rank: 1, score: game.score });
		expect(board.today?.me).toBeNull();
	});

	test("outside December no run starts, and the last board stays", async () => {
		const u = await makeUser();
		setSystemTime(new Date("2027-02-01T00:00:00Z"));
		const start = await call("POST", "/runs", u, { mode: "free" });
		expect(start.status).toBe(409);
		expect(await codeOf(start)).toBe("SLEIGH_SEASON_CLOSED");
		const board = await call("GET", "/leaderboard", null);
		expect(await board.json()).toMatchObject({
			open: false,
			opensAt: "2027-12-01T00:00:00.000Z",
			today: null,
			year: 2026,
		});
	});
});

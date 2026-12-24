// HTTP checks of /api/farm/defence: sign-in gates, validated bodies, a run's
// start and finish (a repeated finish counts once), the size limit and the
// leaderboard, which is open to everyone. The rules are in the service tests.
import { beforeEach, describe, expect, test } from "bun:test";

import type {
	DefenceFinishResult,
	DefenceLeaderboard,
	DefenceRunView,
} from "@hype/contracts/farm-defence";
import { defenceDay } from "@hype/contracts/farm-defence-rules";
import { IDEMPOTENT_REPLAY_HEADER } from "@hype/contracts/idempotency";
import { FarmDefenceBestModel, FarmDefenceRunModel, mongoose } from "@hype/db";
import { Hono } from "hono";

import type { AppEnv } from "../lib/http";
import {
	makeUser,
	type Oid,
	setupTestDb,
	testDbUrl,
} from "../services/commerce/test-helpers";
import { playDefence } from "../services/farm/defence-test-helpers";

// The server modules connect to DATABASE_URL on import.
process.env.DATABASE_URL = testDbUrl("routes");
process.env.JOBS_ENABLED = "false";
const { onError } = await import("../lib/http");
const { farmDefenceRoutes } = await import("./farm-defence");

setupTestDb("farm-defence-routes");
beforeEach(async () => {
	await Promise.all([
		FarmDefenceRunModel.deleteMany({}),
		FarmDefenceBestModel.deleteMany({}),
	]);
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
app.route("/api/farm/defence", farmDefenceRoutes);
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
	return app.request(`/api/farm/defence${path}`, {
		body: body === undefined ? undefined : JSON.stringify(body),
		headers,
		method,
	});
}

const codeOf = async (res: Response) =>
	((await res.json()) as { error: { code: string } }).error.code;

/** Starts a free run whose fight began `ms` ago. */
async function startRun(user: Oid, ms: number) {
	const res = await call("POST", "/runs", user, { mode: "free" });
	expect(res.status).toBe(201);
	const run = (await res.json()) as DefenceRunView;
	await FarmDefenceRunModel.collection.updateOne(
		{ _id: new mongoose.Types.ObjectId(run.id) },
		{ $set: { startedAt: new Date(Date.now() - ms) } }
	);
	return run;
}

const TEN_MINUTES = 600_000;

describe("sign-in and validation", () => {
	test("a run needs a session; the board does not", async () => {
		const id = new mongoose.Types.ObjectId().toHexString();
		const start = await call("POST", "/runs", null, { mode: "free" });
		expect(start.status).toBe(401);
		const finish = await call("POST", `/runs/${id}/finish`, null, {
			orders: [],
			ticks: 0,
		});
		expect(finish.status).toBe(401);
		const board = await call("GET", "/leaderboard", null);
		expect(board.status).toBe(200);
		expect((await board.json()) as DefenceLeaderboard).toEqual({
			allTime: { me: null, rows: [] },
			day: defenceDay(new Date()),
			today: { me: null, rows: [] },
		});
	});

	test("orders off the field or of an unknown crop are refused", async () => {
		const u = await makeUser();
		const run = await startRun(u, TEN_MINUTES);
		const squash = { act: "plant", crop: "squash", lane: 0, tick: 0, tile: 0 };
		for (const order of [
			{ ...squash, lane: 5 },
			{ ...squash, tile: 8 },
			{ ...squash, tick: -1 },
			{ ...squash, crop: "corn" },
			{ act: "win", tick: 0 },
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one request at a time (rate limits, readable failures)
			const res = await call("POST", `/runs/${run.id}/finish`, u, {
				orders: [order],
				ticks: 10,
			});
			expect(res.status).toBe(400);
		}
	});

	test("a body past the size limit is refused before it is read", async () => {
		const u = await makeUser();
		const run = await startRun(u, TEN_MINUTES);
		const res = await call("POST", `/runs/${run.id}/finish`, u, {
			orders: [],
			pad: "x".repeat(140 * 1024),
			ticks: 0,
		});
		expect(res.status).toBe(413);
		expect(await codeOf(res)).toBe("PAYLOAD_TOO_LARGE");
	});
});

describe("a run", () => {
	test("the replay decides, and a repeated finish counts once", async () => {
		const u = await makeUser();
		const run = await startRun(u, TEN_MINUTES);
		const { input } = playDefence(run.seed, run.day, 2);
		const key = crypto.randomUUID();
		// A claimed result in the body is ignored.
		const body = { ...input, waves: 40 };
		const path = `/runs/${run.id}/finish`;
		const first = await call("POST", path, u, body, key);
		expect(first.status).toBe(200);
		const result = (await first.json()) as DefenceFinishResult;
		expect(result).toMatchObject({ newBest: true, waves: 2 });

		const again = await call("POST", path, u, body, key);
		expect(again.headers.get(IDEMPOTENT_REPLAY_HEADER)).toBe("true");
		expect(await again.json()).toEqual(result);
		const fresh = await call("POST", path, u, body);
		expect(fresh.status).toBe(409);
		expect(await codeOf(fresh)).toBe("DEFENCE_RUN_FINISHED");

		const board = (await (
			await call("GET", "/leaderboard", u)
		).json()) as DefenceLeaderboard;
		expect(board.allTime.me).toMatchObject({ rank: 1, waves: 2 });
		expect(board.today.me).toBeNull();
	});

	test("a fight longer than the time since the start is refused", async () => {
		const u = await makeUser();
		const run = await startRun(u, 0);
		const { input } = playDefence(run.seed, run.day, 2);
		const res = await call("POST", `/runs/${run.id}/finish`, u, input);
		expect(res.status).toBe(422);
		expect(await codeOf(res)).toBe("DEFENCE_REPLAY_REJECTED");
	});
});

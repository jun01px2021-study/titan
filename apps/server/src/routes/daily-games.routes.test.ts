/// <reference types="bun" />
// HTTP-level checks of Daily Games: a visitor's read, the guards of the
// player routes (sign-in, Idempotency-Key, validation), an exact replay, six
// requests at once, and that no route buys or trades a coin. The 18+ check is
// in lib/age-gate.routes.test.ts.
import {
	afterAll,
	beforeAll,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";

import type {
	DailyGamesResponse,
	PlayResponse,
} from "@hype/contracts/daily-games/types";
import { IDEMPOTENT_REPLAY_HEADER } from "@hype/contracts/idempotency";
import { mongoose } from "@hype/db";
import { Hono } from "hono";

import type { AppEnv } from "../lib/http";
import type { DailyPlayer } from "../services/daily-games/account";
import {
	holdings,
	makeCatalogue,
	makePlayer,
} from "../services/daily-games/testing";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../testing/db";

// The server modules read DATABASE_URL on import.
process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
const { onError } = await import("../lib/http");
const { dailyGamesRoutes } = await import("./daily-games");

setDefaultTimeout(60_000);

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
	await next();
});
app.route("/api/arcade/daily", dailyGamesRoutes);
app.onError(onError);

function post(
	path: string,
	player: DailyPlayer | null,
	body: unknown = {},
	key: string | null = crypto.randomUUID()
) {
	const headers: Record<string, string> = {
		"content-type": "application/json",
	};
	if (player) {
		headers["x-test-user"] = player.userId;
	}
	if (key) {
		headers["idempotency-key"] = key;
	}
	return app.request(`/api/arcade/daily${path}`, {
		body: JSON.stringify(body),
		headers,
		method: "POST",
	});
}

const read = async (player: DailyPlayer | null) => {
	const res = await app.request("/api/arcade/daily", {
		headers: player ? { "x-test-user": player.userId } : {},
	});
	expect(res.status).toBe(200);
	return (await res.json()) as DailyGamesResponse;
};

const codeOf = async (res: Response) =>
	((await res.json()) as { error: { code: string } }).error.code;

beforeAll(async () => {
	if (mongoose.connection.readyState !== 1) {
		await mongoose.connect(SERVER_TEST_DB_URL);
	}
	await resetTestDatabase();
	await makeCatalogue();
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

describe("GET /api/arcade/daily", () => {
	test("signed out: the weekly bonus, no state; signed in: a fresh card", async () => {
		const visitor = await read(null);
		expect(visitor.state).toBeNull();
		expect(visitor.weeklyBonus).toHaveLength(3);
		const { state } = await read(await makePlayer());
		expect(state).toMatchObject({
			claimedToday: false,
			coins: 0,
			maxCoins: 3,
			openPlay: null,
		});
		expect(state?.games).toHaveLength(3);
	});
});

describe("the player routes", () => {
	test("need a session, an Idempotency-Key and a real choice", async () => {
		const player = await makePlayer({ coins: 3 });
		expect((await post("/claim", null)).status).toBe(401);
		expect((await post("/plays", null, { game: "supply-drop" })).status).toBe(
			401
		);
		const noKey = await post("/claim", player, {}, null);
		expect(noKey.status).toBe(400);
		expect(await codeOf(noKey)).toBe("IDEMPOTENCY_KEY_REQUIRED");
		const bodies = [{ game: "roulette" }, {}, { game: "supply-drop", seed: 1 }];
		for (const body of bodies) {
			// biome-ignore lint/performance/noAwaitInLoops: three requests
			expect((await post("/plays", player, body)).status).toBe(400);
		}
		const started = await post("/plays", player, { game: "supply-drop" });
		const { play } = (await started.json()) as PlayResponse;
		const moves = [
			{ crate: 3, turn: 0 },
			{ crate: 0 },
			{ crate: 0, haul: "big", turn: 0 },
			{ crate: 0, locker: 0, turn: 0 },
		];
		for (const body of moves) {
			// biome-ignore lint/performance/noAwaitInLoops: four requests
			const res = await post(`/plays/${play.id}/moves`, player, body);
			expect(res.status).toBe(400);
		}
		expect((await holdings(player)).gems).toHaveLength(0);
	});

	test("the same key replays the start and the payout, both once", async () => {
		const player = await makePlayer({ coins: 2 });
		const start = crypto.randomUUID();
		const game = { game: "supply-drop" };
		const first = await (await post("/plays", player, game, start)).json();
		const again = await post("/plays", player, game, start);
		expect(again.headers.get(IDEMPOTENT_REPLAY_HEADER)).toBe("true");
		expect(await again.json()).toEqual(first);
		const { play } = first as PlayResponse;
		const path = `/plays/${play.id}/moves`;
		const last = crypto.randomUUID();
		const choice = { crate: 1, turn: 0 };
		const paid = await (await post(path, player, choice, last)).json();
		const replay = await post(path, player, choice, last);
		expect(replay.headers.get(IDEMPOTENT_REPLAY_HEADER)).toBe("true");
		expect(await replay.json()).toEqual(paid);
		const late = await post(path, player, choice);
		expect(late.status).toBe(409);
		expect(await codeOf(late)).toBe("PLAY_OVER");
		const held = await holdings(player);
		expect(held.account?.coins).toBe(1);
		expect(held.gems).toHaveLength(1);
		expect(held.xp).toHaveLength(1);
	});

	test("six claims at once with their own keys give one coin", async () => {
		const player = await makePlayer();
		const results = await Promise.all(
			Array.from({ length: 6 }, () => post("/claim", player))
		);
		// A loser is told it was claimed, or to retry (503 TRANSACTION_CONFLICT).
		expect(results.every((r) => [200, 409, 503].includes(r.status))).toBe(true);
		expect(results.filter((r) => r.status === 200)).toHaveLength(1);
		expect((await holdings(player)).account?.coins).toBe(1);
	});

	test("no route buys, stakes or trades a coin", () => {
		const routes = [
			...new Set(
				dailyGamesRoutes.routes
					.filter((r) => r.method !== "ALL")
					.map((r) => `${r.method} ${r.path}`)
			),
		].sort();
		expect(routes).toEqual([
			"GET /",
			"POST /claim",
			"POST /plays",
			"POST /plays/:id/moves",
		]);
	});
});

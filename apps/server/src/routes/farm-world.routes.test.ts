// HTTP checks of /api/farm/world: open to everyone, validated queries and
// SteamIDs, and what a signed-in friend gets on top. The order, the search
// and who is hidden are in the service tests.
import { beforeEach, describe, expect, test } from "bun:test";

import type { FarmVisit, FarmWorldPage } from "@hype/contracts/farm-world";
import { FarmPlotModel, ProfileModel } from "@hype/db";
import { Hono } from "hono";

import type { AppEnv } from "../lib/http";
import { setupTestDb, testDbUrl } from "../services/commerce/test-helpers";
import { befriend, player, stock } from "../services/farm/test-helpers";

// The server modules connect to DATABASE_URL on import.
process.env.DATABASE_URL = testDbUrl("routes");
process.env.JOBS_ENABLED = "false";
const { onError } = await import("../lib/http");
const { farmWorldRoutes } = await import("./farm-world");

setupTestDb("farm-world-routes");
beforeEach(async () => {
	await FarmPlotModel.deleteMany({});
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
app.route("/api/farm/world", farmWorldRoutes);
app.onError(onError);

const get = (path = "", user?: string) =>
	app.request(`/api/farm/world${path}`, {
		headers: user ? { "x-test-user": user } : {},
	});

const read = async <T>(path: string, user?: string) =>
	(await (await get(path, user)).json()) as T;

const codeOf = async (res: Response) =>
	((await res.json()) as { error: { code: string } }).error.code;

async function farmer() {
	const p = await player();
	await stock(p.userId, { crop: { cropId: "pumpkin", water: 0 }, drips: 61 });
	await FarmPlotModel.updateOne(
		{ userId: p.userId },
		{ $set: { harvests: 2 } }
	);
	return p;
}

describe("GET /", () => {
	test("lists farms without a session and goes on from the cursor", async () => {
		const a = await farmer();
		const b = await farmer();
		const res = await get("?limit=1");
		expect(res.status).toBe(200);
		const first = (await res.json()) as FarmWorldPage;
		expect(first.items.map((f) => f.player.steamId)).toEqual([a.steamId]);
		const second = await read<FarmWorldPage>(
			`?limit=1&cursor=${first.nextCursor}`
		);
		expect(second.items.map((f) => f.player.steamId)).toEqual([b.steamId]);
		expect(second.nextCursor).toBeNull();
	});

	test("searches by name", async () => {
		const p = await farmer();
		await farmer();
		await ProfileModel.updateOne(
			{ userId: p.userId },
			{ $set: { name: "Heavy Harvest" } }
		);
		const page = await read<FarmWorldPage>("?q=heavy%20h");
		expect(page.items.map((f) => f.player.name)).toEqual(["Heavy Harvest"]);
	});

	test("a bad cursor, limit or an endless search is refused", async () => {
		const cursor = await get("?cursor=nonsense");
		expect(cursor.status).toBe(400);
		expect(await codeOf(cursor)).toBe("INVALID_CURSOR");
		expect((await get("?limit=1000")).status).toBe(400);
		expect((await get(`?q=${"a".repeat(65)}`)).status).toBe(400);
	});
});

describe("GET /:steamId", () => {
	test("shows a farm to anyone, without what the owner holds", async () => {
		const p = await farmer();
		const res = await get(`/${p.steamId}`);
		expect(res.status).toBe(200);
		const visit = (await res.json()) as FarmVisit;
		expect(visit).toMatchObject({
			crops: [{ bed: 1, id: "pumpkin" }],
			friend: null,
			harvests: 2,
			mine: false,
		});
		for (const key of ["drips", "idle", "land", "seeds", "week"]) {
			expect(visit).not.toHaveProperty(key);
		}
	});

	test("knows the owner and a friend by their session", async () => {
		const p = await farmer();
		const friend = await player();
		await befriend(p.userId, friend.userId, 4, new Date());
		const own = await read<FarmVisit>(`/${p.steamId}`, p.id);
		expect(own.mine).toBe(true);
		const seen = await read<FarmVisit>(`/${p.steamId}`, friend.id);
		expect(seen.friend).toEqual({ eligibleAt: null, wateredToday: false });
	});

	test("an unknown player is 404, a broken SteamID 400", async () => {
		const res = await get("/76561190000000001");
		expect(res.status).toBe(404);
		expect(await codeOf(res)).toBe("PLAYER_NOT_FOUND");
		expect((await get("/not-a-steamid")).status).toBe(400);
	});
});

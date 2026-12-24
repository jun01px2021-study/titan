// HTTP checks of /api/mine: hidden while the flag is off, sign-in, bodies, the
// Idempotency-Key on every action, and a smelt that is sent twice at the same
// moment or again later is paid once.
import {
	afterAll,
	beforeAll,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import { IDEMPOTENT_REPLAY_HEADER } from "@hype/contracts/idempotency";
import type { MineSmeltResult } from "@hype/contracts/mine";
import {
	emptyLevels,
	MINE_GRAINS_MAX,
	MINE_RULES,
	mineBarPrice,
} from "@hype/contracts/mine-rules";
import { LedgerEntryModel, MineModel, mongoose, ProfileModel } from "@hype/db";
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
const { mineRoutes } = await import("./mine");
const { setFlag } = await import("../services/core/flags");
const { player } = await import("../services/farm/test-helpers");

setDefaultTimeout(60_000);

type Oid = mongoose.Types.ObjectId;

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
app.route("/api/mine", mineRoutes);
app.onError(onError);

function send(
	method: "GET" | "POST",
	path: string,
	user: Oid | null,
	body?: unknown,
	{ key = crypto.randomUUID() }: { key?: string | null } = {}
) {
	const headers: Record<string, string> = {
		"content-type": "application/json",
	};
	if (user) {
		headers["x-test-user"] = String(user);
	}
	if (key && method !== "GET") {
		headers["idempotency-key"] = key;
	}
	return Promise.resolve(
		app.request(`/api/mine${path}`, {
			body: body === undefined ? undefined : JSON.stringify(body),
			headers,
			method,
		})
	);
}

const setMine = (on: boolean) =>
	setFlag("mine", on, new mongoose.Types.ObjectId());
const richMine = (userId: Oid) =>
	MineModel.create({
		dugAt: new Date(),
		grains: MINE_GRAINS_MAX,
		hitsAt: new Date(0),
		levels: emptyLevels(),
		userId,
		v: 1,
	});
const credits = async (userId: Oid) =>
	(await ProfileModel.findOne({ userId }).lean())?.credits ?? 0;
const smelts = (userId: Oid) =>
	LedgerEntryModel.countDocuments({ reason: "mine.smelt", userId });

const ACTIONS = [
	["/dig", { hits: 5 }],
	["/helpers", { count: 1, from: 0, helper: "pickaxe" }],
	["/smelt", { bars: 1, from: 0 }],
	["/blast", { from: 0 }],
] as const;

beforeAll(async () => {
	if (mongoose.connection.readyState !== 1) {
		await mongoose.connect(SERVER_TEST_DB_URL);
	}
	await resetTestDatabase();
	await setMine(true);
});
afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

describe("who gets in", () => {
	test("while the flag is off every route answers 404", async () => {
		const p = await player();
		await setMine(false);
		expect((await send("GET", "", p.userId)).status).toBe(404);
		for (const [path, body] of ACTIONS) {
			// biome-ignore lint/performance/noAwaitInLoops: one request at a time
			expect((await send("POST", path, p.userId, body)).status).toBe(404);
		}
		await setMine(true);
		expect((await send("GET", "", p.userId)).status).toBe(200);
	});

	test("every route needs a sign-in, every action a key", async () => {
		const p = await player();
		expect((await send("GET", "", null)).status).toBe(401);
		for (const [path, body] of ACTIONS) {
			// biome-ignore lint/performance/noAwaitInLoops: one request at a time
			expect((await send("POST", path, null, body)).status).toBe(401);
			const bare = await send("POST", path, p.userId, body, { key: null });
			expect(bare.status).toBe(400);
		}
		expect(await MineModel.countDocuments({ userId: p.userId })).toBe(0);
	});

	test("numbers out of range are refused", async () => {
		const p = await player();
		for (const [path, body] of [
			["/dig", { hits: MINE_RULES.maxBundle + 1 }],
			["/dig", { hits: 1.5 }],
			["/helpers", { count: -1, from: 0, helper: "pickaxe" }],
			["/helpers", { count: 1, from: 0, helper: "drill" }],
			["/smelt", { bars: 0, from: 0 }],
			["/smelt", { bars: MINE_RULES.barsPerDay + 1, from: 0 }],
		] as const) {
			// biome-ignore lint/performance/noAwaitInLoops: one request at a time
			expect((await send("POST", path, p.userId, body)).status).toBe(400);
		}
	});
});

describe("smelting pays once", () => {
	test("the same request at the same moment and again later", async () => {
		const p = await player();
		await richMine(p.userId);
		const key = crypto.randomUUID();
		const order = { bars: 4, from: 0 };
		const first = await Promise.all(
			[1, 2, 3, 4, 5].map(() =>
				send("POST", "/smelt", p.userId, order, { key })
			)
		);
		const paid = first.filter((res) => res.status === 200);
		expect(paid.length).toBeGreaterThan(0);
		expect(first.every((res) => [200, 409].includes(res.status))).toBe(true);
		const again = await send("POST", "/smelt", p.userId, order, { key });
		expect(again.status).toBe(200);
		expect(again.headers.get(IDEMPOTENT_REPLAY_HEADER)).toBeTruthy();
		const result = (await again.json()) as MineSmeltResult;
		expect(result.creditsCents).toBe(4 * MINE_RULES.barCents);
		expect(await credits(p.userId)).toBe(4 * MINE_RULES.barCents);
		expect(await smelts(p.userId)).toBe(1);
		const row = await MineModel.findOne({ userId: p.userId }).lean();
		expect(row?.grains).toBe(MINE_GRAINS_MAX - mineBarPrice(0, 4));
	});

	test("two tabs that both saw no bars yet, each with its own key", async () => {
		const p = await player();
		await richMine(p.userId);
		const order = { bars: 1, from: 0 };
		const sent = await Promise.all(
			[1, 2, 3].map(() => send("POST", "/smelt", p.userId, order))
		);
		expect(sent.map((res) => res.status).sort()).toEqual([200, 409, 409]);
		expect(await credits(p.userId)).toBe(MINE_RULES.barCents);
		expect(await smelts(p.userId)).toBe(1);
	});
});

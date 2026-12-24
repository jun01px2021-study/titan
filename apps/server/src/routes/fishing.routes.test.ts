// HTTP checks of /api/fishing: hidden while the flag is off, sign-in, bodies,
// the Idempotency-Key on every action, and a sale that is sent twice at the
// same moment or again later is paid once.
import {
	afterAll,
	beforeAll,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import type { FishingSellResult } from "@hype/contracts/fishing";
import { IDEMPOTENT_REPLAY_HEADER } from "@hype/contracts/idempotency";
import {
	FishingModel,
	LedgerEntryModel,
	mongoose,
	ProfileModel,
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
const { fishingRoutes } = await import("./fishing");
const { setFlag } = await import("../services/core/flags");
const { player } = await import("../services/farm/test-helpers");
const { angler, basketItem } = await import("../services/fishing/test-helpers");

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
app.route("/api/fishing", fishingRoutes);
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
		app.request(`/api/fishing${path}`, {
			body: body === undefined ? undefined : JSON.stringify(body),
			headers,
			method,
		})
	);
}

const setFishing = (on: boolean) =>
	setFlag("fishing", on, new mongoose.Types.ObjectId());
const credits = async (userId: Oid) =>
	(await ProfileModel.findOne({ userId }).lean())?.credits ?? 0;
const sales = (userId: Oid) =>
	LedgerEntryModel.countDocuments({ reason: "fishing.sell", userId });

const LINE = "0123456789abcdef01234567";
const ACTIONS = [
	["/cast", { calm: false, cut: false }],
	["/strike", { line: LINE }],
	["/reel", { line: LINE, toggles: [1] }],
	["/sell", {}],
	["/release", {}],
] as const;
const READS = ["", "/board", `/bite?line=${LINE}`];

beforeAll(async () => {
	if (mongoose.connection.readyState !== 1) {
		await mongoose.connect(SERVER_TEST_DB_URL);
	}
	await resetTestDatabase();
	await setFishing(true);
});
afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

describe("who gets in", () => {
	test("while the flag is off every route answers 404", async () => {
		const p = await player();
		await setFishing(false);
		for (const path of READS) {
			// biome-ignore lint/performance/noAwaitInLoops: one request at a time
			expect((await send("GET", path, p.userId)).status).toBe(404);
		}
		for (const [path, body] of ACTIONS) {
			// biome-ignore lint/performance/noAwaitInLoops: one request at a time
			expect((await send("POST", path, p.userId, body)).status).toBe(404);
		}
		await setFishing(true);
		expect((await send("GET", "", p.userId)).status).toBe(200);
	});

	test("every route needs a sign-in, every action a key", async () => {
		const p = await player();
		for (const path of READS) {
			// biome-ignore lint/performance/noAwaitInLoops: one request at a time
			expect((await send("GET", path, null)).status).toBe(401);
		}
		for (const [path, body] of ACTIONS) {
			// biome-ignore lint/performance/noAwaitInLoops: one request at a time
			expect((await send("POST", path, null, body)).status).toBe(401);
			const bare = await send("POST", path, p.userId, body, { key: null });
			expect(bare.status).toBe(400);
		}
		expect(await FishingModel.countDocuments({ userId: p.userId })).toBe(0);
	});

	test("bodies out of shape are refused, and lines that are not there", async () => {
		const p = await player();
		for (const [path, body] of [
			["/cast", { calm: "yes" }],
			["/strike", { line: "nope" }],
			["/reel", { line: LINE, toggles: [0] }],
			["/reel", { line: LINE, toggles: [1.5] }],
			["/reel", { line: LINE, toggles: Array.from({ length: 5000 }, () => 1) }],
			["/sell", { ids: [] }],
		] as const) {
			// biome-ignore lint/performance/noAwaitInLoops: one request at a time
			expect((await send("POST", path, p.userId, body)).status).toBe(400);
		}
		for (const path of ["/strike", "/reel"]) {
			const body = { line: LINE, toggles: [1] };
			// biome-ignore lint/performance/noAwaitInLoops: one request at a time
			expect((await send("POST", path, p.userId, body)).status).toBe(409);
		}
	});
});

describe("selling pays once", () => {
	test("the same request at the same moment and again later", async () => {
		const p = await player();
		const item = basketItem("bass");
		await angler(p.userId, { basket: [item, basketItem("boot")] });
		const key = crypto.randomUUID();
		const order = { ids: [String(item._id)] };
		const first = await Promise.all(
			[1, 2, 3, 4, 5].map(() => send("POST", "/sell", p.userId, order, { key }))
		);
		expect(first.some((res) => res.status === 200)).toBe(true);
		expect(first.every((res) => [200, 409].includes(res.status))).toBe(true);
		const again = await send("POST", "/sell", p.userId, order, { key });
		expect(again.status).toBe(200);
		expect(again.headers.get(IDEMPOTENT_REPLAY_HEADER)).toBeTruthy();
		const result = (await again.json()) as FishingSellResult;
		expect(result.creditsCents).toBe(item.cents);
		expect(await credits(p.userId)).toBe(item.cents);
		expect(await sales(p.userId)).toBe(1);
	});
});

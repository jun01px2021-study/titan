// HTTP checks of /api/hire (#1758): sign-in, one hold per idempotency key, the
// staff side and who may change the fee. The rules are tested in services/hire.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import type { HireBoard, HireJobView, HireMine } from "@hype/contracts/hire";
import { mongoose } from "@hype/db";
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
const { hireRoutes } = await import("./hire");
const helpers = await import("../services/hire/test-helpers");
const {
	askInput,
	expectBalanced,
	gemsOf,
	joinServer,
	makePlayer,
	makeServer,
	offerInput,
	openDeal,
} = helpers;

setDefaultTimeout(60_000);

type Oid = mongoose.Types.ObjectId;

const app = new Hono<AppEnv>();
app.use(async (c, next) => {
	const id = c.req.header("x-test-user");
	c.set(
		"user",
		id
			? ({
					id,
					name: "Tester",
					role: c.req.header("x-test-role") ?? "user",
				} as unknown as NonNullable<AppEnv["Variables"]["user"]>)
			: null
	);
	c.set("profile", null);
	await next();
});
app.route("/api/hire", hireRoutes);
app.onError(onError);

async function send(
	method: "DELETE" | "GET" | "POST" | "PUT",
	path: string,
	user: Oid | null,
	body?: unknown,
	{ key = crypto.randomUUID(), role = "user" } = {}
): Promise<Response> {
	return await app.request(`/api/hire${path}`, {
		body: method === "GET" ? undefined : JSON.stringify(body ?? {}),
		headers: {
			"content-type": "application/json",
			"idempotency-key": key,
			"x-test-role": role,
			...(user ? { "x-test-user": String(user) } : {}),
		},
		method,
	});
}

const jsonOf = async <T>(res: Response) => (await res.json()) as T;
const codeOf = async (res: Response) =>
	(await jsonOf<{ error: { code: string } }>(res)).error.code;

beforeAll(async () => {
	if (mongoose.connection.readyState !== 1) {
		await mongoose.connect(SERVER_TEST_DB_URL);
	}
	await resetTestDatabase();
});

beforeEach(async () => {
	await clearTestDatabase();
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

describe("/api/hire", () => {
	test("the board is public, everything else needs a sign-in", async () => {
		expect((await send("GET", "", null)).status).toBe(200);
		expect((await send("GET", "/mine", null)).status).toBe(401);
		const offer = await send("POST", "/offer", null, offerInput());
		expect(offer.status).toBe(401);
	});

	test("offer, ask, yes and end; the same yes sent again changes nothing", async () => {
		const serverId = await makeServer();
		const hirer = await makePlayer({ gems: 2000 });
		const target = await makePlayer();
		await joinServer(target, serverId);
		expect(
			(await send("POST", "/offer", target.userId, offerInput())).status
		).toBe(200);
		const { offers } = await jsonOf<HireBoard>(await send("GET", "", null));
		const asked = await send(
			"POST",
			"/ask",
			hirer.userId,
			askInput(offers[0]?.id ?? "")
		);
		expect(asked.status).toBe(201);
		const { job } = await jsonOf<{ job: HireJobView }>(asked);

		const key = crypto.randomUUID();
		for (let i = 0; i < 2; i += 1) {
			// biome-ignore lint/performance/noAwaitInLoops: the repeat comes after the first
			const yes = await send(
				"POST",
				`/jobs/${job.id}/answer`,
				target.userId,
				{ accept: true },
				{ key }
			);
			expect(yes.status).toBe(200);
		}
		expect(await gemsOf(hirer)).toBe(200);
		const mine = await jsonOf<HireMine>(
			await send("GET", "/mine", hirer.userId)
		);
		expect(mine).toMatchObject({ gems: 200, job: { heldGems: 1800 } });

		expect(
			(await send("POST", `/jobs/${job.id}/end`, hirer.userId)).status
		).toBe(200);
		expect(await gemsOf(hirer)).toBe(2000);
		const again = await send("POST", `/jobs/${job.id}/end`, hirer.userId);
		expect(again.status).toBe(409);
		expect(await codeOf(again)).toBe("HIRE_WRONG_STATE");
	});

	test("take an offer down", async () => {
		const player = await makePlayer();
		await send("POST", "/offer", player.userId, offerInput());
		expect((await send("DELETE", "/offer", player.userId)).status).toBe(200);
		const mine = await jsonOf<HireMine>(
			await send("GET", "/mine", player.userId)
		);
		expect(mine.offer).toBeNull();
	});
});

describe("/api/hire/admin", () => {
	test("moderators see and end jobs, players do not", async () => {
		const { hirer, job } = await openDeal();
		const staff = new mongoose.Types.ObjectId();
		expect((await send("GET", "/admin/jobs", hirer.userId)).status).toBe(403);
		const list = await send("GET", "/admin/jobs?tab=open", staff, undefined, {
			role: "mod",
		});
		const { items } = await jsonOf<{ items: HireJobView[] }>(list);
		expect(items.map((j) => j.id)).toEqual([String(job._id)]);
		const ended = await send(
			"POST",
			`/admin/jobs/${job._id}/end`,
			staff,
			{ reason: "Asked for help" },
			{ role: "mod" }
		);
		expect(ended.status).toBe(200);
		expect(await gemsOf(hirer)).toBe(2000);
		await expectBalanced(job._id);
	});

	test("only root changes the fee", async () => {
		const staff = new mongoose.Types.ObjectId();
		const body = { feePercent: 15, reason: "Owner asked" };
		const asMod = await send("PUT", "/admin/settings", staff, body, {
			role: "mod",
		});
		expect(asMod.status).toBe(403);
		const asRoot = await send("PUT", "/admin/settings", staff, body, {
			role: "root",
		});
		expect(asRoot.status).toBe(200);
		const board = await jsonOf<HireBoard>(await send("GET", "", null));
		expect(board.feePercent).toBe(15);
	});
});

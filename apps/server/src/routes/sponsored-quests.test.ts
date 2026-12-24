// HTTP checks of /api/sponsored-quests (#174): sending one holds its credits
// once per Idempotency-Key, the staff routes need a moderator and are logged,
// a quest is private to its sponsor, and bad input is refused.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";

import { IDEMPOTENT_REPLAY_HEADER } from "@hype/contracts/idempotency";
import type {
	SponsoredQuestActionResult,
	SponsoredQuestCreateResult,
	SponsoredQuestMine,
	SponsoredQuestOptions,
	SponsoredQuestQueuePage,
} from "@hype/contracts/sponsored-quests";
import { mongoose, ServerLogModel, SponsoredQuestModel } from "@hype/db";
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
const { sponsoredQuestRoutes } = await import("./sponsored-quests");
const { creditsOf, makeProfile, seedLaw } = await import(
	"../services/player-contracts/test-helpers"
);
const { expectBalanced, makeCreator, proposal, START } = await import(
	"../services/sponsored-quests/test-helpers"
);

setDefaultTimeout(60_000);

type Oid = mongoose.Types.ObjectId;

const APPROVED_LOG = /approved sponsored quest/;
const BASE = "/api/sponsored-quests";
const REASON = { reason: "Looks good" };
const MOD = { role: "mod" };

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
app.route(BASE, sponsoredQuestRoutes);
app.onError(onError);

function send(
	method: "GET" | "POST",
	path: string,
	user: Oid | null,
	body?: unknown,
	{ key = crypto.randomUUID(), role = "user" } = {}
) {
	const headers: Record<string, string> = {
		"content-type": "application/json",
		"idempotency-key": key,
		"x-test-role": role,
	};
	if (user) {
		headers["x-test-user"] = String(user);
	}
	return app.request(`${BASE}${path}`, {
		body: method === "GET" ? undefined : JSON.stringify(body ?? {}),
		headers,
		method,
	});
}

const json = async <T>(res: Response | Promise<Response>) =>
	(await (await res).json()) as T;

beforeAll(async () => {
	if (mongoose.connection.readyState !== 1) {
		await mongoose.connect(SERVER_TEST_DB_URL);
	}
	await resetTestDatabase();
});

beforeEach(async () => {
	await clearTestDatabase();
	await seedLaw();
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

async function sent() {
	const sponsor = await makeCreator();
	const res = await send("POST", "", sponsor.userId, proposal());
	const { quest } = await json<SponsoredQuestCreateResult>(res);
	return { id: quest.id, sponsor };
}

describe("the sponsor", () => {
	test("sends one, and a repeat of the request takes nothing more", async () => {
		const { userId } = await makeCreator();
		const key = crypto.randomUUID();
		const first = await send("POST", "", userId, proposal(), { key });
		expect(first.status).toBe(201);
		const body = await json<SponsoredQuestCreateResult>(first);
		expect(body.balanceCents).toBe(START - 1000);
		expect(body.quest).toMatchObject({ escrowCents: 1000, status: "pending" });
		const again = await send("POST", "", userId, proposal(), { key });
		expect(again.headers.get(IDEMPOTENT_REPLAY_HEADER)).toBeTruthy();
		expect(await creditsOf(userId)).toBe(START - 1000);
		expect(await SponsoredQuestModel.countDocuments()).toBe(1);
		const mine = await json<SponsoredQuestMine>(send("GET", "/mine", userId));
		expect(mine.items.map((quest) => quest.id)).toEqual([body.quest.id]);
		const options = await json<SponsoredQuestOptions>(
			send("GET", "/options", userId)
		);
		expect(options).toMatchObject({
			balanceCents: START - 1000,
			open: 1,
			reasons: [],
		});
	});

	test("needs an account, a target of their own and valid numbers", async () => {
		expect((await send("POST", "", null, proposal())).status).toBe(401);
		const plain = await makeProfile({ credits: START });
		expect((await send("POST", "", plain.userId, proposal())).status).toBe(403);
		const { userId } = await makeCreator();
		for (const bad of [
			{ rewardCents: 99 },
			{ slots: 0 },
			{ durationDays: 15 },
			{ rewardCents: 100_000, slots: 11 },
			{ description: "see www.example.com" },
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one request at a time
			const res = await send("POST", "", userId, proposal(bad));
			expect(res.status).toBe(400);
		}
		expect(await creditsOf(userId)).toBe(START);
	});

	test("cancels their own only", async () => {
		const { id, sponsor } = await sent();
		const other = await makeCreator();
		expect((await send("POST", `/${id}/cancel`, other.userId)).status).toBe(
			404
		);
		const done = await json<SponsoredQuestActionResult>(
			send("POST", `/${id}/cancel`, sponsor.userId)
		);
		expect(done.refundedCents).toBe(1000);
		expect(await creditsOf(sponsor.userId)).toBe(START);
		await expectBalanced(id);
	});
});

describe("staff", () => {
	test("only a moderator sees the queue and decides", async () => {
		const { id, sponsor } = await sent();
		expect((await send("GET", "/admin/queue", sponsor.userId)).status).toBe(
			403
		);
		expect(
			(await send("POST", `/admin/${id}/approve`, sponsor.userId, REASON))
				.status
		).toBe(403);
		const staff = await makeProfile();
		const queue = await json<SponsoredQuestQueuePage>(
			send("GET", "/admin/queue", staff.userId, undefined, MOD)
		);
		expect(queue.counts).toEqual({ ended: 0, live: 0, pending: 1 });
		expect(queue.items[0]?.id).toBe(id);
	});

	test("approve needs a reason, is logged, and works once", async () => {
		const { id } = await sent();
		const { userId } = await makeProfile();
		const path = `/admin/${id}/approve`;
		expect((await send("POST", path, userId, {}, MOD)).status).toBe(400);
		const res = await send("POST", path, userId, REASON, MOD);
		expect(res.status).toBe(200);
		expect((await json<SponsoredQuestActionResult>(res)).quest.status).toBe(
			"live"
		);
		expect((await send("POST", path, userId, REASON, MOD)).status).toBe(409);
		const logs = await ServerLogModel.find().lean();
		expect(
			logs.filter((log) => APPROVED_LOG.test(JSON.stringify(log)))
		).toHaveLength(1);
	});

	test("take down gives the credits back", async () => {
		const { id, sponsor } = await sent();
		const { userId } = await makeProfile();
		await send("POST", `/admin/${id}/approve`, userId, REASON, MOD);
		const done = await json<SponsoredQuestActionResult>(
			send("POST", `/admin/${id}/takedown`, userId, REASON, MOD)
		);
		expect(done.quest.status).toBe("taken_down");
		expect(await creditsOf(sponsor.userId)).toBe(START);
		await expectBalanced(id);
	});
});

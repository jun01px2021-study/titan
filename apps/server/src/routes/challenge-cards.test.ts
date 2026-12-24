// HTTP checks of /api/challenge-cards/admin (#111): moderators only, a reason,
// one removal per idempotency key and a line in the staff log.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import type { CardAdminList } from "@hype/contracts/challenge-cards";
import {
	ChallengeCardModel,
	ChallengeCardRunModel,
	mongoose,
	ServerLogModel,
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
const { challengeCardsRoutes } = await import("./challenge-cards");

setDefaultTimeout(60_000);

const MOD = new mongoose.Types.ObjectId();
const REASON = "The name is an insult";

const app = new Hono<AppEnv>();
app.use(async (c, next) => {
	const role = c.req.header("x-test-role");
	c.set(
		"user",
		role
			? ({ id: String(MOD), name: "Tester", role } as unknown as NonNullable<
					AppEnv["Variables"]["user"]
				>)
			: null
	);
	c.set("profile", null);
	await next();
});
app.route("/api/challenge-cards", challengeCardsRoutes);
app.onError(onError);

const list = async (role: string | null, tab = "open") =>
	await app.request(`/api/challenge-cards/admin?tab=${tab}`, {
		headers: role ? { "x-test-role": role } : {},
	});

const remove = async (
	id: string,
	role: string,
	{ key = crypto.randomUUID(), reason = REASON } = {}
) =>
	await app.request(`/api/challenge-cards/admin/${id}/remove`, {
		body: JSON.stringify({ reason }),
		headers: {
			"content-type": "application/json",
			"idempotency-key": key,
			"x-test-role": role,
		},
		method: "POST",
	});

const itemsOf = async (res: Response) =>
	((await res.json()) as CardAdminList).items;

/** An open card with one player on it. */
async function makeCard(): Promise<string> {
	const card = await ChallengeCardModel.create({
		authorId: new mongoose.Types.ObjectId(),
		authorName: "Maker",
		authorSteamId: "76561198000004321",
		code: "kill",
		goal: 50,
		name: "Fifty kills",
	});
	await ChallengeCardRunModel.create({
		cardId: card._id,
		startedAt: new Date(),
		status: "active",
		userId: new mongoose.Types.ObjectId(),
	});
	return String(card._id);
}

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

describe("/api/challenge-cards/admin", () => {
	test("is for moderators and above", async () => {
		const id = await makeCard();
		expect((await list(null)).status).toBe(401);
		expect((await list("user")).status).toBe(403);
		expect((await remove(id, "user")).status).toBe(403);
		const items = await itemsOf(await list("mod"));
		expect(items).toHaveLength(1);
		expect(items[0]).toMatchObject({
			author: { name: "Maker" },
			goal: 50,
			id,
			name: "Fifty kills",
			status: "open",
		});
	});

	test("a removal needs a reason, stops the runs and is logged once", async () => {
		const id = await makeCard();
		expect((await remove(id, "mod", { reason: "" })).status).toBe(400);
		const key = crypto.randomUUID();
		for (let i = 0; i < 2; i += 1) {
			// biome-ignore lint/performance/noAwaitInLoops: the repeat comes after the first
			const res = await remove(id, "mod", { key });
			expect(res.status).toBe(200);
			expect(await res.json()).toEqual({ id, status: "removed" });
		}
		expect((await remove(id, "mod")).status).toBe(404);

		expect(await itemsOf(await list("mod"))).toEqual([]);
		const [removed] = await itemsOf(await list("mod", "removed"));
		expect(removed).toMatchObject({ id, removedReason: REASON });
		const run = await ChallengeCardRunModel.findOne({ cardId: id }).lean();
		expect(run?.status).toBe("stopped");
		const logs = await ServerLogModel.find({
			message: new RegExp(`challenge card .*${id}`),
		}).lean();
		expect(logs).toHaveLength(1);
		expect(logs[0]?.message).toContain(REASON);
	});
});

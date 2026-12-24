// /api/mileage over HTTP (#326): signed-in players only, their own balance and
// ledger, and a claim that a retry with the same key never pays twice. The
// rules themselves: ../services/mileage/mileage.test.ts.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { findMileageReward, MILEAGE_REWARDS } from "@hype/contracts/mileage";
import {
	mileageClaimSchema,
	mileageEntriesSchema,
	mileageSummarySchema,
} from "@hype/contracts/mileage-api";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
process.env.GAME_REV_WATCHER = "false";
process.env.CLIENT_IP_HEADER = "x-real-ip";

const { MileageBalanceModel, MileageEntryModel, mongoose } = await import(
	"@hype/db"
);
const { createApp } = await import("../app");
const { auth } = await import("../services");
const { ENV } = await import("../env.server");
const { makeUser, mintSession } = await import("../authz/personas");
const { sessionCookie } = await import("../testing/session-users");

const app = createApp();
const ORIGIN = new URL(ENV.BETTER_AUTH_URL).origin;
const env = { auth, origin: ORIGIN, secret: ENV.BETTER_AUTH_SECRET };
const HAT = "hat-bowler";
const COST = findMileageReward(HAT)?.cost ?? 0;
const CLAIM = `/api/mileage/rewards/${HAT}/claim`;
let ip = 0;

function req(
	method: string,
	path: string,
	cookie = "",
	key: string = randomUUID()
) {
	ip += 1;
	return app.request(path, {
		headers: {
			cookie,
			"idempotency-key": key,
			origin: ORIGIN,
			"x-real-ip": `10.46.0.${ip % 250}`,
		},
		method,
	});
}

/** A signed-in player with `balance` points. */
async function persona(label: string, balance = 0) {
	const user = await makeUser(env, "user", label);
	const cookie = sessionCookie(await mintSession(env, user.id), env.secret);
	const userId = new mongoose.Types.ObjectId(user.id);
	if (balance > 0) {
		await MileageBalanceModel.create({
			balance,
			earned: balance,
			steamId: user.steamId,
			userId,
		});
	}
	return { ...user, cookie, userId };
}

const codeOf = async (res: Response) =>
	((await res.json()) as { error: { code: string } }).error.code;

beforeAll(resetTestDatabase, 60_000);
afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

test("signed out: 401 everywhere", async () => {
	for (const [method, path] of [
		["GET", "/api/mileage"],
		["GET", "/api/mileage/entries"],
		["POST", CLAIM],
	] as const) {
		// biome-ignore lint/performance/noAwaitInLoops: one request at a time
		expect((await req(method, path)).status).toBe(401);
	}
});

describe("GET /api/mileage", () => {
	test("a new player: nothing yet, and every reward with its cost", async () => {
		const p = await persona("mileage-new");
		const res = await req("GET", "/api/mileage", p.cookie);
		expect(res.status).toBe(200);
		const body = mileageSummarySchema.parse(await res.json());
		expect(body).toMatchObject({ balance: 0, earned: 0, spent: 0 });
		expect(body.rewards).toEqual(
			MILEAGE_REWARDS.map((reward) => ({ ...reward, owned: false }))
		);
	});
});

describe("POST /api/mileage/rewards/:itemId/claim", () => {
	test("a retry with the same key pays once", async () => {
		const p = await persona("mileage-claim", COST + 7);
		const key = randomUUID();
		const first = await req("POST", CLAIM, p.cookie, key);
		expect(first.status).toBe(200);
		expect(mileageClaimSchema.parse(await first.json())).toMatchObject({
			balance: 7,
			cost: COST,
			itemId: HAT,
		});
		const again = await req("POST", CLAIM, p.cookie, key);
		expect(again.status).toBe(200);
		expect(await MileageEntryModel.countDocuments({ userId: p.userId })).toBe(
			1
		);
		const page = await req("GET", "/api/mileage", p.cookie);
		const body = mileageSummarySchema.parse(await page.json());
		expect(body).toMatchObject({ balance: 7, spent: COST });
		expect(body.rewards.find((r) => r.itemId === HAT)?.owned).toBe(true);
		// A new key is a new try: the look is owned.
		const other = await req("POST", CLAIM, p.cookie);
		expect(other.status).toBe(409);
		expect(await codeOf(other)).toBe("MILEAGE_REWARD_OWNED");
	});

	test("too few points: 400, unknown look: 404", async () => {
		const p = await persona("mileage-poor", COST - 1);
		const poor = await req("POST", CLAIM, p.cookie);
		expect(poor.status).toBe(400);
		expect(await codeOf(poor)).toBe("NOT_ENOUGH_MILEAGE");
		const unknown = await req(
			"POST",
			"/api/mileage/rewards/hat-nobody-made/claim",
			p.cookie
		);
		expect(unknown.status).toBe(404);
		expect(await codeOf(unknown)).toBe("MILEAGE_REWARD_NOT_FOUND");
	});
});

describe("GET /api/mileage/entries", () => {
	test("newest first, page by page, and only the player's own", async () => {
		const p = await persona("mileage-entries");
		const other = await persona("mileage-other");
		for (const [i, owner] of [p, p, p, other].entries()) {
			// biome-ignore lint/performance/noAwaitInLoops: rows in order
			await MileageEntryModel.create({
				balanceAfter: (i + 1) * 10,
				day: `2027-01-0${i + 1}`,
				delta: 10,
				key: `day:2027-01-0${i + 1}`,
				kind: "day",
				steamId: owner.steamId,
				userId: owner.userId,
			});
		}
		const read = async (query: string) =>
			mileageEntriesSchema.parse(
				await (
					await req("GET", `/api/mileage/entries?${query}`, p.cookie)
				).json()
			);
		const first = await read("limit=2");
		expect(first.items.map((e) => e.day)).toEqual(["2027-01-03", "2027-01-02"]);
		const rest = await read(`limit=2&cursor=${first.nextCursor}`);
		expect(rest.items.map((e) => e.day)).toEqual(["2027-01-01"]);
		expect(rest.nextCursor).toBeNull();
	});

	test("a broken cursor: 400", async () => {
		const p = await persona("mileage-cursor");
		const res = await req("GET", "/api/mileage/entries?cursor=nope", p.cookie);
		expect(res.status).toBe(400);
		expect(await codeOf(res)).toBe("INVALID_CURSOR");
	});
});

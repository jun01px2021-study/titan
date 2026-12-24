// HTTP-level checks of the coinflip routes: they take Lucky Coins and nothing
// else (#1770); on the spend routes an Idempotency-Key is required, exact
// replays return the stored result without a second spend, and concurrent
// requests cannot stake one balance twice.
import { beforeEach, describe, expect, test } from "bun:test";

import {
	COIN_STAKE_MAX,
	createCoinflipSchema,
	jackpotDepositSchema,
	joinCoinflipSchema,
} from "@hype/contracts/coinflip";
import { IDEMPOTENT_REPLAY_HEADER } from "@hype/contracts/idempotency";
import {
	CoinflipModel,
	InventoryItemModel,
	JackpotModel,
	LedgerEntryModel,
} from "@hype/db";

import { buildTestClient, errorCode } from "../services/casino/test-app";
import {
	clearCollections,
	makeUser,
	profileOf,
	setupTestDb,
	type TestUser,
	testDbUrl,
} from "../services/casino/test-helpers";
import {
	clearInventory,
	makeStakeItems,
} from "../services/coinflip/stake-test-helpers";

process.env.DATABASE_URL = testDbUrl("routes_coinflip");
process.env.JOBS_ENABLED = "false";
const { coinflipRoutes } = await import("./coinflip");
const { ensureCurrentRound } = await import("../services/coinflip/jackpot");
const { post } = await buildTestClient("/api/coinflip", (app) => {
	app.route("/api/coinflip", coinflipRoutes);
});

setupTestDb("routes_coinflip");
beforeEach(async () => {
	await clearCollections();
	await clearInventory();
});

const player = (luckycoins = 1000) => makeUser({ luckycoins });

const coinsOf = async (user: TestUser) =>
	(await profileOf(user.id))?.luckycoins;

/** An open flip of `host` for that many coins; its number. */
const openFlip = async (host: TestUser, coins: number) =>
	(
		(await (await post("/coinflips", host.id, { coins, side: 1 })).json()) as {
			number: number;
		}
	).number;

describe("Lucky Coins only", () => {
	test("items, credits and metal are refused on every way in", async () => {
		const host = await player();
		const rich = await makeUser({ credits: 100_000, luckycoins: 1000 });
		const items = await makeStakeItems(rich, [500]);
		const number = await openFlip(host, 100);
		const { round } = await ensureCurrentRound();
		const ways = [
			["/coinflips", { side: 1 }],
			[`/coinflips/${number}/join`, {}],
			[`/jackpot/rounds/${round}/deposit`, {}],
		] as const;
		const stakes = [
			{ items },
			{ coins: 100, items },
			{ coins: 100, credits: 500 },
			{ amountCents: 500 },
			{ coins: 100, currency: "credits" },
			{ coins: 100, metal: 9 },
			{ coins: 0 },
			{ coins: -100 },
			{ coins: 1.5 },
			{ coins: COIN_STAKE_MAX + 1 },
		];
		const results = await Promise.all(
			ways.flatMap(([path, body]) =>
				stakes.map((stake) => post(path, rich.id, { ...body, ...stake }))
			)
		);
		// The write limit of 20 a minute is per way in, so none is a 429.
		expect(new Set(results.map((res) => res.status))).toEqual(new Set([400]));
		expect(await profileOf(rich.id)).toMatchObject({
			credits: 100_000,
			luckycoins: 1000,
		});
		expect(
			await InventoryItemModel.countDocuments({ userId: rich.userId })
		).toBe(1);
		expect(await LedgerEntryModel.countDocuments({ userId: rich.userId })).toBe(
			0
		);
	});

	test("the bodies know no other way to pay", () => {
		expect(Object.keys(createCoinflipSchema.shape).sort()).toEqual([
			"coins",
			"side",
		]);
		expect(Object.keys(joinCoinflipSchema.shape)).toEqual(["coins"]);
		expect(Object.keys(jackpotDepositSchema.shape)).toEqual(["coins"]);
	});
});

describe("POST /coinflips", () => {
	test("requires an Idempotency-Key", async () => {
		const u = await player();
		const res = await post("/coinflips", u.id, { coins: 100, side: 1 }, null);
		expect(res.status).toBe(400);
		expect(await errorCode(res)).toBe("IDEMPOTENCY_KEY_REQUIRED");
		expect(await CoinflipModel.countDocuments({})).toBe(0);
	});

	test("exact replay returns the same flip and pays once", async () => {
		const u = await player(300);
		const body = { coins: 200, side: 1 };
		const key = crypto.randomUUID();
		const first = await post("/coinflips", u.id, body, key);
		expect(first.status).toBe(201);
		const replay = await post("/coinflips", u.id, body, key);
		expect(replay.status).toBe(201);
		expect(replay.headers.get(IDEMPOTENT_REPLAY_HEADER)).toBe("true");
		expect(await replay.json()).toEqual(await first.json());
		expect(await CoinflipModel.countDocuments({})).toBe(1);
		expect(await coinsOf(u)).toBe(100);
		const again = await post("/coinflips", u.id, body);
		expect(again.status).toBe(400);
		expect(await errorCode(again)).toBe("INSUFFICIENT");
		const reused = await post("/coinflips", u.id, { ...body, side: 2 }, key);
		expect(reused.status).toBe(409);
		expect(await errorCode(reused)).toBe("IDEMPOTENCY_KEY_REUSED");
	});

	test("concurrent creates with distinct keys and coins for one → one flip", async () => {
		const u = await player(100);
		const results = await Promise.all(
			Array.from({ length: 5 }, () =>
				post("/coinflips", u.id, { coins: 100, side: 1 })
			)
		);
		expect(results.filter((r) => r.status === 201)).toHaveLength(1);
		expect(await CoinflipModel.countDocuments({})).toBe(1);
		expect(await coinsOf(u)).toBe(0);
	});
});

describe("POST /coinflips/:number/join and /cancel", () => {
	test("join replay returns the stored result; concurrent joiners → one winner", async () => {
		const host = await player();
		const number = await openFlip(host, 500);
		const joiners = await Promise.all([player(), player(), player()]);
		const keys = joiners.map(() => crypto.randomUUID());
		const join = (i: number) =>
			post(
				`/coinflips/${number}/join`,
				(joiners[i] as TestUser).id,
				{ coins: 500 },
				keys[i]
			);
		const results = await Promise.all(joiners.map((_, i) => join(i)));
		const okIndex = results.findIndex((r) => r.status === 200);
		expect(results.filter((r) => r.status === 200)).toHaveLength(1);
		expect(results.filter((r) => r.status === 409)).toHaveLength(2);
		const firstBody = await results[okIndex]?.json();
		const replay = await join(okIndex);
		expect(replay.status).toBe(200);
		expect(replay.headers.get(IDEMPOTENT_REPLAY_HEADER)).toBe("true");
		expect(await replay.json()).toEqual(firstBody);
		const refused = joiners.filter((_, i) => i !== okIndex);
		expect(await Promise.all(refused.map(coinsOf))).toEqual([1000, 1000]);
		const played = [host, joiners[okIndex] as TestUser];
		expect((await Promise.all(played.map(coinsOf))).sort()).toEqual([
			1500, 500,
		]);
	});

	test("cancel replay returns the stored result instead of NOT_FOUND", async () => {
		const host = await player();
		const number = await openFlip(host, 500);
		const key = crypto.randomUUID();
		const cancel = (withKey?: string) =>
			post(`/coinflips/${number}/cancel`, host.id, {}, withKey);
		expect((await cancel(key)).status).toBe(200);
		const replay = await cancel(key);
		expect(replay.status).toBe(200);
		expect(replay.headers.get(IDEMPOTENT_REPLAY_HEADER)).toBe("true");
		expect((await cancel()).status).toBe(404);
		expect(await coinsOf(host)).toBe(1000);
	});
});

describe("POST /jackpot/rounds/:round/deposit", () => {
	test("replay returns the stored deposit; parallel deposits by one user → one entry", async () => {
		const u = await player();
		const { round } = await ensureCurrentRound();
		const key = crypto.randomUUID();
		const deposit = (withKey?: string) =>
			post(`/jackpot/rounds/${round}/deposit`, u.id, { coins: 100 }, withKey);
		expect((await deposit(key)).status).toBe(201);
		const replay = await deposit(key);
		expect(replay.status).toBe(201);
		expect(replay.headers.get(IDEMPOTENT_REPLAY_HEADER)).toBe("true");
		const parallel = await Promise.all([1, 2, 3].map(() => deposit()));
		expect(parallel.every((r) => r.status === 409)).toBe(true);
		const jp = await JackpotModel.findOne({ round }).lean();
		expect(jp?.participants).toHaveLength(1);
		expect(jp?.coins).toBe(100);
		expect(await coinsOf(u)).toBe(900);
	});
});

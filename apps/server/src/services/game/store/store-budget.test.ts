// The storeSpentCents budget and store purchases (13 Dec 2026 HK lockout,
// #825): a purchase over the limit is rejected on its own, whether it is
// larger than the whole hourly limit or only overflows an hour already in
// use. The server token is never suspended by a budget. With the default
// limit the dearest order fits a busy hour, and staff hear of it (#1902).
//
// Run: TEST_DATABASE_URL=mongodb://127.0.0.1:27017/hype_test_game_store_budget?replicaSet=rs0 bun test src/services/game/store/store-budget.test.ts
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";

import {
	GameAlertModel,
	GameServerBudgetModel,
	GameServerModel,
	NotificationModel,
	UserModel,
} from "@hype/db";
import {
	BUDGET_UNUSUAL,
	DEAREST_ORDER_CENTS,
	STORE_PRICE_MAX_CENTS,
} from "@hype/game-contract";

import type { App } from "../../../app";
import { hourOf } from "../core/budgets";
import { setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";
import {
	A,
	join,
	only,
	owned,
	profileOf,
	resetStore,
	SHOP_ITEM,
	STORE_MODELS,
	seedCatalog,
	seedItems,
} from "./test-kit";

let app: App;

setDefaultTimeout(30_000);

beforeAll(async () => {
	app = await setupGameTests([...STORE_MODELS]);
}, 120_000);

beforeEach(resetStore);

async function buy(
	sim: SimServer,
	quantity: number,
	itemRef = SHOP_ITEM,
	expectedUnitPriceCents = 800
) {
	const row = sim.emit(
		"store.purchase",
		A,
		{ expectedUnitPriceCents, itemRef: String(itemRef), quantity },
		{ immediate: true }
	);
	const { results } = await sim.flush();
	return only(results, sim, row.seq);
}

async function official(spentLimitCents: number) {
	const sim = await createSimServer(app);
	await GameServerModel.updateOne(
		{ _id: sim.serverId },
		{ $set: { "budgets.storeSpentCents": spentLimitCents } }
	);
	await join(sim, A, 100_000);
	return sim;
}

describe("store.purchase and the storeSpentCents budget", () => {
	test("one purchase above the whole hourly limit is rejected; the token stays usable", async () => {
		await seedCatalog();
		const sim = await official(3000);
		// A is an admin: the breach must not notify them (#1948).
		await UserModel.updateOne({ steamId: A }, { $set: { role: "admin" } });
		const admin = await UserModel.findOne({ steamId: A }).lean();
		// 5 × 800 × 0.95 = 3800 cents, above the 3000 limit on its own.
		expect(await buy(sim, 5)).toMatchObject({
			code: "BUDGET_EXCEEDED",
			status: "rejected",
		});
		expect((await profileOf(A))?.credits).toBe(100_000);
		const server = await GameServerModel.findById(sim.serverId).lean();
		expect(server?.suspendedAt ?? null).toBeNull();
		expect((await sim.request("GET", "/ping")).status).toBe(200);
		expect(
			await GameAlertModel.countDocuments({
				"data.field": "storeSpentCents",
				kind: "budgetExceeded",
				serverId: sim.serverId,
			})
		).toBe(1);
		expect(
			await NotificationModel.countDocuments({
				recipientId: admin?._id,
				type: { $regex: "^game\\.server\\." },
			})
		).toBe(0);
		// The same player can still buy something that fits.
		expect((await buy(sim, 1)).status).toBe("applied");
		expect((await profileOf(A))?.credits).toBe(100_000 - 800);
	});

	test("a purchase that overflows an hour already in use is rejected; the token stays usable", async () => {
		await seedCatalog();
		const sim = await official(2000);
		expect((await buy(sim, 1)).status).toBe("applied");
		expect((await buy(sim, 1)).status).toBe("applied");
		// 1600 used; 800 more would make 2400, above 2000: a drain, not one oversize buy.
		expect(await buy(sim, 1)).toMatchObject({
			code: "BUDGET_EXCEEDED",
			status: "rejected",
		});
		expect((await profileOf(A))?.credits).toBe(100_000 - 1600);
		const server = await GameServerModel.findById(sim.serverId).lean();
		expect(server?.suspendedAt ?? null).toBeNull();
		expect((await sim.request("GET", "/ping")).status).toBe(200);
		expect(
			await GameAlertModel.countDocuments({
				"data.field": "storeSpentCents",
				kind: "budgetExceeded",
				serverId: sim.serverId,
			})
		).toBe(1);
	});

	test("ten of the dearest item go through on an official server in a busy hour, and staff are told", async () => {
		const dearest = 7001;
		const [itemId] = (
			await seedItems([
				{ legacyId: dearest, name: "Dearest", price: STORE_PRICE_MAX_CENTS },
			])
		).values();
		const sim = await createSimServer(app);
		const start = 2_000_000_000;
		await join(sim, A, start);
		// A is an admin: unusual spending pages them.
		await UserModel.updateOne({ steamId: A }, { $set: { role: "admin" } });
		const admin = await UserModel.findOne({ steamId: A }).lean();
		// The busiest real hour so far is already on the server's count.
		const busiest = 170_047_291;
		await GameServerBudgetModel.updateOne(
			{ hour: hourOf(new Date()), serverId: sim.serverId },
			{ $inc: { storeSpentCents: busiest } },
			{ upsert: true }
		);
		for (const _ of [1, 2]) {
			// biome-ignore lint/performance/noAwaitInLoops: one order after the other
			expect(await buy(sim, 10, dearest, STORE_PRICE_MAX_CENTS)).toMatchObject({
				result: { quantity: 10, totalCents: DEAREST_ORDER_CENTS },
				status: "applied",
			});
		}
		expect((await profileOf(A))?.credits).toBe(start - 2 * DEAREST_ORDER_CENTS);
		expect(await owned(A, itemId)).toBe(20);
		// Still counted per server.
		const rows = await GameServerBudgetModel.find({
			serverId: sim.serverId,
		}).lean<{ creditsSpentCents: number; storeSpentCents: number }[]>();
		expect(rows.reduce((n, r) => n + r.storeSpentCents, 0)).toBe(
			busiest + 2 * DEAREST_ORDER_CENTS
		);
		expect(rows.reduce((n, r) => n + r.creditsSpentCents, 0)).toBe(0);
		expect(DEAREST_ORDER_CENTS).toBeGreaterThan(
			BUDGET_UNUSUAL.storeSpentCents ?? Number.POSITIVE_INFINITY
		);
		expect(
			await GameAlertModel.countDocuments({
				"data.field": "storeSpentCents",
				kind: "budgetWarning",
				serverId: sim.serverId,
			})
		).toBeGreaterThanOrEqual(1);
		expect(
			await NotificationModel.countDocuments({
				recipientId: admin?._id,
				type: "game.server.budgetWarning",
			})
		).toBeGreaterThanOrEqual(1);
		expect(
			await GameAlertModel.countDocuments({
				kind: "budgetExceeded",
				serverId: sim.serverId,
			})
		).toBe(0);
	});
});

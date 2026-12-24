// Staff routes for withdrawals: approving needs a recent Steam sign-in, and an
// order the bot may have made an offer for is only closed after a look on Steam.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
process.env.GAME_REV_WATCHER = "false";

const { ExchangeOrderModel, LedgerEntryModel, mongoose, SessionModel } =
	await import("@hype/db");
const { routeHarness } = await import("../testing/route-harness");
const { createTestClient } = await import("../testing/test-client");

const { app, makeUser, origin } = await routeHarness();
const call = createTestClient(app, { origin });

type Player = Awaited<ReturnType<typeof makeUser>>;
let admin: Player;
let player: Player;

const oid = (id: string) => new mongoose.Types.ObjectId(id);
const errorOf = async (res: Response) =>
	((await res.json()) as { error: { code: string; details?: unknown } }).error;

const placeOrder = async (payout?: Record<string, unknown>) => {
	const { insertedId } = await ExchangeOrderModel.collection.insertOne({
		amount: 27,
		date: new Date(),
		gemsSpent: 3000,
		...(payout ? { payout } : {}),
		status: "pending",
		steamId: player.steamId,
		type: "Withdraw Gems",
		userId: oid(player.id),
	});
	return String(insertedId);
};

beforeAll(async () => {
	await resetTestDatabase();
	admin = await makeUser("admin", "admin");
	player = await makeUser("player");
});
afterAll(clearTestDatabase);

describe("POST /api/tradebot/admin/payouts/:id/approve", () => {
	test("needs a Steam sign-in from the last 10 minutes", async () => {
		const id = await placeOrder();
		const path = `/api/tradebot/admin/payouts/${id}/approve`;
		// Fresh: the next rule answers (the bot sends nothing in this setup).
		const fresh = await call("POST", path, { user: admin });
		expect(fresh.status).toBe(503);
		expect((await errorOf(fresh)).code).toBe("PAYOUTS_OFF");

		await SessionModel.collection.updateMany(
			{ userId: { $in: [oid(admin.id), admin.id] } },
			{ $set: { createdAt: new Date(Date.now() - 60 * 60_000) } }
		);
		const old = await call("POST", path, { user: admin });
		expect(old.status).toBe(403);
		expect((await errorOf(old)).code).toBe("REAUTH_REQUIRED");
	});
});

describe("POST /api/tradebot/admin/payouts/debts/settle", () => {
	test("root clears what a player owes, once and with a reason", async () => {
		const path = "/api/tradebot/admin/payouts/debts/settle";
		const root = await makeUser("root", "root");
		await LedgerEntryModel.create({
			balanceAfter: 0,
			currency: "gems",
			delta: 0,
			meta: { owed: 1200 },
			reason: "exchange.bot-reversed-owed",
			userId: oid(player.id),
		});
		const body = { currency: "gems", reason: "paid back", userId: player.id };
		const settle = (user: Player, over = {}) =>
			call("POST", path, { body: { ...body, ...over }, user });
		expect((await settle(admin)).status).toBe(403);
		expect((await settle(root, { reason: "" })).status).toBe(400);
		const done = await settle(root);
		expect(done.status).toBe(200);
		expect(await done.json()).toEqual({ settled: 1200 });
		const again = await settle(root);
		expect(again.status).toBe(409);
		expect((await errorOf(again)).code).toBe("NOTHING_OWED");
	});
});

describe("POST /api/tradebot/admin/payouts/test-alert", () => {
	const path = "/api/tradebot/admin/payouts/test-alert";

	test("is for admins only", async () => {
		expect((await call("POST", path, { user: player })).status).toBe(403);
	});

	test("says so when the message did not go out", async () => {
		// No Discord channel in this setup.
		const res = await call("POST", path, { user: admin });
		expect(res.status).toBe(503);
		expect((await errorOf(res)).code).toBe("ALERT_NOT_SENT");
	});
});

describe("POST /api/commerce/admin/orders/refund", () => {
	test("asks for the look on Steam, then closes the withdrawal", async () => {
		const id = await placeOrder({
			offerIds: ["7000000001"],
			reason: "OFFER_MISMATCH",
			state: "review",
		});
		const path = "/api/commerce/admin/orders/refund";
		const asked = await call("POST", path, {
			body: { orderId: id },
			user: admin,
		});
		expect(asked.status).toBe(409);
		expect(await errorOf(asked)).toMatchObject({
			code: "STEAM_CHECK_REQUIRED",
			details: {
				orders: [{ id, offerIds: ["7000000001"], reason: "OFFER_MISMATCH" }],
			},
		});
		const done = await call("POST", path, {
			body: { checkedOnSteam: true, orderId: id },
			user: admin,
		});
		expect(done.status).toBe(200);
		expect((await ExchangeOrderModel.findById(id).lean())?.status).toBe(
			"refunded"
		);
	});
});

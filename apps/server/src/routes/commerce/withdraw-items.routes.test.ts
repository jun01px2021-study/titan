// TF2 items for gems over HTTP (#524): anyone may look at what the bot has,
// and while bot delivery is switched off no order is taken.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import {
	type WithdrawStock,
	withdrawStockSchema,
} from "@hype/contracts/item-withdrawals";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";

const BOT = "76561198000000001";
process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
process.env.GAME_REV_WATCHER = "false";
process.env.TRADEBOT_BOT_STEAMID = BOT;

const { ExchangeOrderModel, mongoose } = await import("@hype/db");
const { routeHarness } = await import("../../testing/route-harness");
const { createTestClient } = await import("../../testing/test-client");
const { botHolds, closeBotStock, openBotStock } = await import(
	"../../services/commerce/testing/bot-stock"
);
const { key } = await import("../../services/tf2/trading/testing/board");

const { app, get, makeUser, origin } = await routeHarness();
const call = createTestClient(app, { origin });

const ITEMS = "/api/commerce/exchange/items";
const ORDER = "/api/commerce/exchange/withdraw-items";

beforeAll(async () => {
	await resetTestDatabase();
	await openBotStock();
	await botHolds([key("1"), key("2")]);
}, 60_000);

afterAll(async () => {
	closeBotStock();
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

describe("withdrawing TF2 items", () => {
	test("a guest sees the items, their price and that delivery is off", async () => {
		const { body, status } = await get<WithdrawStock>(ITEMS);
		expect(status).toBe(200);
		expect(withdrawStockSchema.parse(body)).toMatchObject({
			delivery: "off",
			items: [{ available: 2, gems: 42_223, kind: "key" }],
			readable: true,
		});
		// Which copies it holds is the bot's business.
		expect(JSON.stringify(body)).not.toContain("assetId");
	});

	test("an order needs an account and an open bot, and leaves nothing behind", async () => {
		const { body } = await get<WithdrawStock>(ITEMS);
		const order = {
			items: [{ key: body.items[0]?.key, quantity: 1 }],
			total: 42_223,
		};
		expect((await call("POST", ORDER, { body: order })).status).toBe(401);
		const user = await makeUser("item-player");
		const wrong = await call("POST", ORDER, {
			body: { ...order, items: [] },
			user,
		});
		expect(wrong.status).toBe(400);
		const closed = await call("POST", ORDER, { body: order, user });
		expect(closed.status).toBe(503);
		expect(await closed.json()).toMatchObject({
			error: { code: "ITEM_DELIVERY_CLOSED" },
		});
		expect(await ExchangeOrderModel.countDocuments({})).toBe(0);
	});
});

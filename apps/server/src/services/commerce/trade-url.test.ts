// Orders that end in a Steam trade need the trade URL of the player's own
// Steam account (#1738); converting gems does not.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";

import { ExchangeOrderModel, ProfileModel, StockModel } from "@hype/db";

import { FOREIGN_TRADE_URL, ownTradeUrl } from "../../testing/trade-url";
import { exchangeOverview, sellGems, withdrawGems } from "./exchange";
import { createTf2Order } from "./exchange-tf2";
import { createMetalOrder } from "./metal-orders";
import { makeUser, type Oid, profileOf, setupTestDb } from "./test-helpers";
import { openWithdrawals } from "./testing/open-withdrawals";
import { hasOwnTradeUrl } from "./trade-url";

setupTestDb("trade-url");
beforeAll(openWithdrawals);

const STEAM_ID = "76561198000000001";
const id = () => crypto.randomUUID();
const refinedLeft = async () =>
	(await StockModel.findOne({ type: "refined" }).lean())?.quantity;

beforeEach(async () => {
	await StockModel.deleteMany({});
	await StockModel.create([
		{ priceCents: 250, quantity: 5, type: "key" },
		{ priceCents: 5, quantity: 10, type: "refined" },
	]);
});

const ORDERS: [string, (userId: Oid) => Promise<unknown>][] = [
	["withdrawing metal", (userId) => withdrawGems(userId, 1, id())],
	[
		"paying with metal",
		(userId) => createMetalOrder(userId, { refined: 3, want: "gems" }, id()),
	],
	["buying keys by card", (userId) => createTf2Order(userId, "key", 1)],
];

describe("the player's own trade URL", () => {
	test("is one of their account, with a token Steam can use", () => {
		const own = ownTradeUrl(STEAM_ID);
		const saved = (tradeUrl: string | null) =>
			hasOwnTradeUrl({ steamId: STEAM_ID, tradeUrl });
		expect(saved(own)).toBe(true);
		expect(saved(` ${own} `)).toBe(true);
		expect(saved(FOREIGN_TRADE_URL)).toBe(false);
		expect(saved(own.replace("abcdEFGH", "x"))).toBe(false);
		expect(saved("")).toBe(false);
		expect(saved(null)).toBe(false);
	});

	test("the Bank page is told whether there is one", async () => {
		const own = await makeUser();
		const foreign = await makeUser({}, { tradeUrl: FOREIGN_TRADE_URL });
		expect((await exchangeOverview(own)).hasTradeUrl).toBe(true);
		expect((await exchangeOverview(foreign)).hasTradeUrl).toBe(false);
	});
});

describe.each(ORDERS)("%s", (_name, order) => {
	test.each([
		["no trade URL", "", "Save your Steam trade URL first"],
		["another account's trade URL", FOREIGN_TRADE_URL, "not the one of your"],
	])("%s: refused, nothing changes", async (_case, tradeUrl, text) => {
		const userId = await makeUser({ gems: 5000 }, { tradeUrl });
		await expect(order(userId)).rejects.toMatchObject({
			code: "TRADE_URL_REQUIRED",
			message: expect.stringContaining(text),
			status: 400,
		});
		expect(await ExchangeOrderModel.countDocuments({ userId })).toBe(0);
		expect((await profileOf(userId))?.gems).toBe(5000);
		expect(await refinedLeft()).toBe(10);
	});

	test("works with the player's own", async () => {
		const userId = await makeUser({ gems: 5000 });
		await order(userId);
		expect(await ExchangeOrderModel.countDocuments({ userId })).toBe(1);
	});
});

test("a repeated request is answered after the trade URL is gone", async () => {
	const userId = await makeUser({ gems: 5000 });
	const key = id();
	const first = await withdrawGems(userId, 1, key);
	await ProfileModel.updateOne({ userId }, { $set: { tradeUrl: "" } });
	expect(await withdrawGems(userId, 1, key)).toMatchObject({
		order: { id: first.order.id },
		replayed: true,
	});
	expect((await profileOf(userId))?.gems).toBe(4000);
});

test("converting gems needs no trade URL", async () => {
	const userId = await makeUser({ gems: 100 }, { tradeUrl: "" });
	await sellGems(userId, 100, id());
	expect((await profileOf(userId))?.credits).toBe(3000);
});

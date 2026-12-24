// Gems for picked TF2 items (#524): the price comes from the server, the exact
// copies are held and paid once, two players never get the same copy, and
// gems and items come back when an order is given back.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import { withdrawItemsRequestSchema } from "@hype/contracts/item-withdrawals";
import {
	ExchangeOrderModel,
	mongoose,
	StockModel,
	Tf2ItemPriceModel,
	WITHDRAWAL_SETTINGS_KEY,
	WithdrawalSettingsModel,
} from "@hype/db";

import { FOREIGN_TRADE_URL } from "../../testing/trade-url";
import {
	key,
	ownedItem,
	scattergun,
	TEAM_SPIRIT,
	unusualCaptain,
} from "../tf2/trading/testing/board";
import { DEFINDEX, EFFECT } from "../tf2/trading/testing/fixture-catalog";
import type { TradebotConfig } from "../tradebot/config";
import { withdrawGems } from "./exchange";
import { adminQueue, processOrders } from "./exchange-admin";
import { cancelWithdrawal } from "./exchange-cancel";
import { recordBotStock, withdrawPrice, withdrawStock } from "./item-stock";
import { withdrawItems } from "./item-withdraw";
import {
	ledgerOf,
	makeUser,
	type Oid,
	profileOf,
	race,
	setupTestDb,
} from "./test-helpers";
import {
	botConfig,
	botHolds,
	botSays,
	closeBotStock,
	highsAt,
	openBotStock,
	setPrice,
} from "./testing/bot-stock";
import { openWithdrawals } from "./testing/open-withdrawals";
import { giveTestTradeBan, rateTestPlayer } from "./testing/trade-standing";

setupTestDb("item-withdraw");
beforeAll(openWithdrawals);
afterAll(closeBotStock);

const GUN = { defindex: DEFINDEX.scattergun } as const;
/** 18 scrap are two refined. */
const GUN_SCRAP = 18;
const GUN_GEMS = 2000;
/** 380 scrap at 1,000 gems per nine, rounded up. */
const KEY_GEMS = 42_223;
const DAY_MS = 86_400_000;

const rowNamed = async (name: string, config: TradebotConfig = botConfig) => {
	const { items } = await withdrawStock(config);
	return items.find((item) => item.name === name);
};
const gunKey = async () => (await rowNamed("Scattergun"))?.key ?? "";

const buy = (
	userId: Oid,
	itemKey: string,
	options: { id?: string; quantity?: number; total?: number } = {}
) => {
	const { id = crypto.randomUUID(), quantity = 1 } = options;
	const total = options.total ?? quantity * GUN_GEMS;
	return withdrawItems(
		botConfig,
		userId,
		{ items: [{ key: itemKey, quantity }], total },
		id
	);
};

const gemsOf = async (userId: Oid) => (await profileOf(userId))?.gems;

beforeEach(async () => {
	await ExchangeOrderModel.deleteMany({});
	await openBotStock();
	await setPrice(GUN, GUN_SCRAP);
});

describe("what can be withdrawn", () => {
	test("copies of one item are one row, at 1,000 gems a refined, rounded up", async () => {
		await botHolds([scattergun("1"), scattergun("2"), key("3")]);
		const stock = await withdrawStock(botConfig);
		expect(stock).toMatchObject({
			delivery: "open",
			maxRefined: 50,
			readable: true,
		});
		expect(
			stock.items.map(({ available, gems, kind }) => [kind, available, gems])
		).toEqual([
			["weapon", 2, GUN_GEMS],
			["key", 1, KEY_GEMS],
		]);
		expect(withdrawPrice(9)).toBe(1000);
		expect(withdrawPrice(0.5)).toBe(56);
	});

	test("nothing without a price, with an old one, or worth more than the list says", async () => {
		const captain = {
			defindex: DEFINDEX.teamCaptain,
			effect: EFFECT.burningFlames,
			quality: "unusual",
		} as const;
		await setPrice(captain, 900);
		await botHolds([
			unusualCaptain("10", EFFECT.scorchingFlames),
			unusualCaptain("11", EFFECT.burningFlames, TEAM_SPIRIT),
			ownedItem("12", { ...GUN, craftNumber: 7 }),
			scattergun("13", { tradable: false }),
			// A spell, a strange part or the like.
			{ ...scattergun("15"), extras: true },
		]);
		expect((await withdrawStock(botConfig)).items).toEqual([]);

		await botHolds([scattergun("14")]);
		expect(await rowNamed("Scattergun")).toBeDefined();
		await setPrice(GUN, GUN_SCRAP, DAY_MS + 60_000);
		expect(await rowNamed("Scattergun")).toBeUndefined();
	});

	test("nothing while its price is far under what it was", async () => {
		await botHolds([scattergun("1")]);
		await Tf2ItemPriceModel.updateMany(
			{},
			{ $set: { saleHighs: highsAt(40) } }
		);
		expect(await rowNamed("Scattergun")).toBeUndefined();
		await Tf2ItemPriceModel.updateMany(
			{},
			{ $set: { saleHighs: highsAt(20) } }
		);
		expect((await rowNamed("Scattergun"))?.gems).toBe(GUN_GEMS);
		// The guide price alone sells nothing.
		await Tf2ItemPriceModel.updateMany({}, { $set: { saleScrap: null } });
		expect(await rowNamed("Scattergun")).toBeUndefined();
	});

	test("a price read once is shown while orders are closed, not sold", async () => {
		await botHolds([scattergun("1")]);
		const saleHighs = [{ at: new Date(), scrap: GUN_SCRAP }];
		await Tf2ItemPriceModel.updateMany({}, { $set: { saleHighs } });
		expect(await rowNamed("Scattergun")).toBeUndefined();
		const closed = {
			...botConfig,
			payouts: { ...botConfig.payouts, items: false },
		};
		expect((await rowNamed("Scattergun", closed))?.gems).toBe(GUN_GEMS);
	});

	test("only what both the bot and Steam say it has", async () => {
		await botHolds([scattergun("1"), scattergun("2")], [scattergun("2")]);
		expect((await rowNamed("Scattergun"))?.available).toBe(1);
	});

	test("a report that comes in late does not replace a newer one", async () => {
		await botHolds([scattergun("1"), scattergun("2")]);
		await recordBotStock(
			[{ assetId: "1", name: "Scattergun" }],
			new Date(Date.now() - 60_000)
		);
		expect((await rowNamed("Scattergun"))?.available).toBe(2);
	});

	test("metal owed to metal withdrawals is not offered twice", async () => {
		const refined = (id: string) =>
			ownedItem(id, { defindex: DEFINDEX.refined });
		await botHolds([refined("1"), refined("2"), refined("3")]);
		const player = await makeUser({ gems: 2000 });
		await withdrawGems(player, 2, crypto.randomUUID());
		const { items } = await withdrawStock(botConfig);
		expect(items.map((item) => [item.available, item.gems])).toEqual([
			[1, 1000],
		]);
	});

	for (const status of ["pending", "failed"] as const) {
		test(`a key somebody paid for by card is not offered (${status})`, async () => {
			await botHolds([key("1"), key("2")]);
			const userId = await makeUser();
			await ExchangeOrderModel.create({
				amount: 1,
				status,
				steamId: "76561198000000009",
				type: "Buy Keys",
				userId,
			});
			const { items } = await withdrawStock(botConfig);
			expect(items.map((item) => item.available)).toEqual([1]);
		});
	}
});

describe("while the bot does not deliver", () => {
	const off: TradebotConfig = {
		...botConfig,
		payouts: { ...botConfig.payouts, enabled: false },
	};

	test("the items show, and an order is refused without taking gems", async () => {
		await botHolds([scattergun("1")]);
		const { delivery, items } = await withdrawStock(off);
		expect([delivery, items.length]).toEqual(["off", 1]);
		const player = await makeUser({ gems: GUN_GEMS });
		await expect(
			withdrawItems(
				off,
				player,
				{ items: [{ key: await gunKey(), quantity: 1 }], total: GUN_GEMS },
				crypto.randomUUID()
			)
		).rejects.toMatchObject({ code: "ITEM_DELIVERY_CLOSED", status: 503 });
		expect(await gemsOf(player)).toBe(GUN_GEMS);
	});

	test("metal alone can be switched on", async () => {
		await botHolds([scattergun("1")]);
		const metalOnly: TradebotConfig = {
			...botConfig,
			payouts: { ...botConfig.payouts, items: false },
		};
		expect((await withdrawStock(metalOnly)).delivery).toBe("off");
	});

	test("a bot that says it does not work takes no order", async () => {
		await botHolds([scattergun("1")]);
		expect((await withdrawStock(botConfig)).delivery).toBe("open");
		await botSays({ healthy: false });
		expect((await withdrawStock(botConfig)).delivery).toBe("offline");
	});

	test("a bot that went quiet takes no order", async () => {
		await botHolds([scattergun("1")]);
		const itemKey = await gunKey();
		const old = new Date(Date.now() - 6 * 60_000);
		await botHolds([scattergun("1")], [scattergun("1")], old);
		expect((await withdrawStock(botConfig)).delivery).toBe("offline");
		const player = await makeUser({ gems: GUN_GEMS });
		await expect(buy(player, itemKey)).rejects.toMatchObject({
			code: "ITEM_DELIVERY_CLOSED",
		});
	});
});

describe("ordering", () => {
	test("holds the copies and takes the gems in one step", async () => {
		await botHolds([scattergun("1"), scattergun("2"), scattergun("3")]);
		const player = await makeUser({ gems: 5000 });
		const { gems, order } = await buy(player, await gunKey(), { quantity: 2 });
		expect(gems).toBe(1000);
		expect(order).toMatchObject({
			delivery: { offerId: null, reason: null, step: "held" },
			gemsSpent: 4000,
			status: "pending",
		});
		const stored = await ExchangeOrderModel.findById(order.id).lean();
		expect(stored?.gemsWithdrawable).toBe(4000);
		expect(order.items.map((item) => item.assetId)).toEqual(["1", "2"]);
		expect((await rowNamed("Scattergun"))?.available).toBe(1);
		expect(await ledgerOf(player, "exchange.withdraw")).toHaveLength(1);
		const stock = await StockModel.findOne({ type: "refined" }).lean();
		expect(stock?.quantity).toBe(1000);
	});

	test("without the player's own trade URL nothing is held or taken", async () => {
		await botHolds([scattergun("1")]);
		const itemKey = await gunKey();
		const urls = ["", FOREIGN_TRADE_URL];
		const refused = urls.map(async (tradeUrl) => {
			const player = await makeUser({ gems: GUN_GEMS }, { tradeUrl });
			await expect(buy(player, itemKey)).rejects.toMatchObject({
				code: "TRADE_URL_REQUIRED",
			});
			expect(await gemsOf(player)).toBe(GUN_GEMS);
		});
		await Promise.all(refused);
		expect((await rowNamed("Scattergun"))?.available).toBe(1);
	});

	test("staff see the picked items, not an amount of metal", async () => {
		await botHolds([scattergun("1"), scattergun("2")]);
		const player = await makeUser({ gems: 5000 });
		await buy(player, await gunKey(), { quantity: 2 });
		const row = (await adminQueue()).find(
			({ user }) => user.id === String(player)
		);
		expect(row).toMatchObject({ amount: 0, count: 1 });
		expect(row?.items.map((item) => item.assetId)).toEqual(["1", "2"]);
	});

	test("the same request sent again is the same order", async () => {
		await botHolds([scattergun("1"), scattergun("2")]);
		const player = await makeUser({ gems: 5000 });
		const itemKey = await gunKey();
		const id = crypto.randomUUID();
		const first = await buy(player, itemKey, { id });
		const again = await buy(player, itemKey, { id });
		expect(again).toMatchObject({
			order: { id: first.order.id },
			replayed: true,
		});
		expect(await gemsOf(player)).toBe(3000);
		await expect(
			buy(player, itemKey, { id, quantity: 2 })
		).rejects.toMatchObject({ code: "IDEMPOTENCY_KEY_REUSED", status: 422 });
		expect(await ExchangeOrderModel.countDocuments({})).toBe(1);
	});

	test("one player gets the last copy, and only that one pays", async () => {
		await botHolds([scattergun("1")]);
		const itemKey = await gunKey();
		const players = await Promise.all(
			Array.from({ length: 5 }, () => makeUser({ gems: GUN_GEMS }))
		);
		const { failed, ok } = await race(5, (i) =>
			buy(players[i] as Oid, itemKey)
		);
		expect(ok).toHaveLength(1);
		for (const error of failed) {
			expect(error).toMatchObject({ code: "ITEMS_TAKEN", status: 409 });
		}
		const gems = await Promise.all(players.map(gemsOf));
		expect(gems.reduce<number>((sum, n) => sum + (n ?? 0), 0)).toBe(
			4 * GUN_GEMS
		);
		expect(await ExchangeOrderModel.countDocuments({})).toBe(1);
	});

	test("the database itself refuses a second open order for a copy", async () => {
		await botHolds([scattergun("1")]);
		const { order } = await buy(
			await makeUser({ gems: GUN_GEMS }),
			await gunKey()
		);
		const stored = await ExchangeOrderModel.findById(order.id).lean();
		await expect(
			ExchangeOrderModel.create({
				...stored,
				_id: new mongoose.Types.ObjectId(),
				idempotencyKey: crypto.randomUUID(),
			})
		).rejects.toMatchObject({
			code: 11_000,
			keyPattern: { "items.assetId": 1 },
		});
		// Metal orders have no copies and never block each other.
		const other = await makeUser({ gems: 2000 });
		await withdrawGems(other, 1, crypto.randomUUID());
		await withdrawGems(other, 1, crypto.randomUUID());
	});

	test("never charges more than was shown, and charges less when it got cheaper", async () => {
		await botHolds([scattergun("1")]);
		const player = await makeUser({ gems: 9000 });
		const itemKey = await gunKey();
		await setPrice(GUN, 27);
		await expect(buy(player, itemKey)).rejects.toMatchObject({
			code: "PRICE_CHANGED",
			details: { currency: "gems", price: 3000 },
		});
		expect(await gemsOf(player)).toBe(9000);
		await setPrice(GUN, 9);
		expect((await buy(player, itemKey)).gems).toBe(8000);
	});

	test("refuses too many copies, too much at once and too few gems", async () => {
		await botHolds([scattergun("1"), key("2"), key("3")]);
		const player = await makeUser({ gems: 100 });
		const itemKey = await gunKey();
		await expect(buy(player, itemKey, { quantity: 2 })).rejects.toMatchObject({
			code: "ITEMS_TAKEN",
			details: { available: 1, key: itemKey },
		});
		const keys = (await withdrawStock(botConfig)).items.find(
			(item) => item.kind === "key"
		);
		await expect(
			buy(player, keys?.key ?? "", { quantity: 2, total: 2 * KEY_GEMS })
		).rejects.toMatchObject({ code: "ORDER_TOO_LARGE" });
		await expect(buy(player, itemKey)).rejects.toMatchObject({
			code: "REQUIREMENTS_NOT_MET",
			details: { requirements: [{ have: 100, key: "gems", need: GUN_GEMS }] },
		});
		expect(await ExchangeOrderModel.countDocuments({})).toBe(0);
		expect(await gemsOf(player)).toBe(100);
	});

	test("a player who misses a requirement gets no items", async () => {
		await botHolds([scattergun("1")]);
		const player = await makeUser({ gems: GUN_GEMS });
		const itemKey = await gunKey();
		const settings = { key: WITHDRAWAL_SETTINGS_KEY };
		await WithdrawalSettingsModel.updateOne(settings, {
			$set: { minLevel: 50 },
		});
		try {
			await expect(buy(player, itemKey)).rejects.toMatchObject({
				code: "REQUIREMENTS_NOT_MET",
				status: 403,
			});
		} finally {
			await openWithdrawals();
		}
		expect(await gemsOf(player)).toBe(GUN_GEMS);
	});

	test("a trade ban or a reputation below the minimum gets no items", async () => {
		await botHolds([scattergun("1")]);
		const itemKey = await gunKey();
		const banned = await makeUser({ gems: GUN_GEMS });
		await giveTestTradeBan(banned, (await profileOf(banned))?.steamId ?? "");
		const distrusted = await makeUser({ gems: GUN_GEMS });
		await rateTestPlayer(distrusted, 1, "negative");
		await WithdrawalSettingsModel.updateOne(
			{ key: WITHDRAWAL_SETTINGS_KEY },
			{ $set: { minReputation: 0 } }
		);
		try {
			await expect(buy(banned, itemKey)).rejects.toMatchObject({
				code: "REQUIREMENTS_NOT_MET",
				details: { requirements: [{ key: "tradeBan" }] },
			});
			await expect(buy(distrusted, itemKey)).rejects.toMatchObject({
				code: "REQUIREMENTS_NOT_MET",
				details: { requirements: [{ key: "reputation" }] },
			});
		} finally {
			await openWithdrawals();
		}
		expect(await gemsOf(banned)).toBe(GUN_GEMS);
		expect(await gemsOf(distrusted)).toBe(GUN_GEMS);
	});
});

describe("giving it back", () => {
	test("a cancelled order frees the items and returns the gems once", async () => {
		await botHolds([scattergun("1")]);
		const player = await makeUser({ gems: GUN_GEMS });
		const { order } = await buy(player, await gunKey());
		expect(await rowNamed("Scattergun")).toBeUndefined();
		await cancelWithdrawal(player, order.id);
		await cancelWithdrawal(player, order.id);
		expect(await gemsOf(player)).toBe(GUN_GEMS);
		expect((await rowNamed("Scattergun"))?.available).toBe(1);
		const stock = await StockModel.findOne({ type: "refined" }).lean();
		expect(stock?.quantity).toBe(1000);
		// The freed copy can be ordered again.
		expect((await buy(player, await gunKey())).order.status).toBe("pending");
	});

	test("items staff delivered by hand are not offered again", async () => {
		await botHolds([scattergun("1")]);
		const player = await makeUser({ gems: GUN_GEMS });
		const { order } = await buy(player, await gunKey());
		await processOrders(
			"deliver",
			{ orderId: order.id },
			{
				id: String(new mongoose.Types.ObjectId()),
				name: "Staff",
				steamId: "76561198000000009",
			}
		);
		expect(await rowNamed("Scattergun")).toBeUndefined();
	});
});

describe("the request", () => {
	const line = (itemKey: string, quantity = 1) => ({ key: itemKey, quantity });
	const accepts = (items: unknown[]) =>
		withdrawItemsRequestSchema.safeParse({ items, total: 1 }).success;

	test("names each item once and at most 50 items", () => {
		expect(accepts([line("a"), line("b", 49)])).toBe(true);
		expect(accepts([line("a"), line("a")])).toBe(false);
		expect(accepts([line("a", 26), line("b", 25)])).toBe(false);
		expect(accepts([line("a", 0)])).toBe(false);
		expect(accepts([])).toBe(false);
	});
});

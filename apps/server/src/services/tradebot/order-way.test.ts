// The player's choice between the bot's offer and the code (#1849): kept on the
// order, switched while it is open, and never paid twice.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";

import {
	KeyPaymentModel,
	KeyPaymentOrderModel,
	KeyTradeOfferModel,
	mongoose,
	NotificationModel,
	ProfileModel,
	StockModel,
} from "@hype/db";
import { getBalances } from "@hype/db/lib/wallet";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";
import { claimOrder, listUnfulfilled, releaseOrder } from "./bot-orders";
import { type TradebotConfig, tradebotConfigFromEnv } from "./config";
import { fulfilOrder } from "./fulfil";
import {
	claimOrderOffer,
	claimSentOffer,
	listOrderOffers,
	orderOfferReady,
	recordOrderOfferSent,
	releaseOrderOffer,
} from "./order-offers";
import { requestBotOffer, sendItMyself } from "./order-way";
import { cancelOrder, createOrder, getCurrentOrder } from "./orders";
import { adminFailOrder } from "./refunds";

const off: TradebotConfig = {
	...tradebotConfigFromEnv({}),
	botSteamId: "76561198000000001",
	enabled: true,
	heartbeatMaxAgeMs: null,
	maxBotFulfilsPerHour: 10_000,
};
const config: TradebotConfig = {
	...off,
	orderOffers: { enabled: true, maxOpen: 200 },
};

/** With the yearly price of the Titan+ page. */
const yearly: TradebotConfig = { ...config, keysPerYear: 10 };

/** SteamID64 of the account number 0. */
const FIRST_STEAM_ID = 76_561_197_960_265_728n;
const PAYS = 76_050; // two keys at the prices below
const TWO_KEYS = { amount: 2, give: "keys", want: "gems" } as const;

let seq = 0;
const nextId = () => {
	seq += 1;
	return String(9_500_000_000 + seq);
};

async function makeUser() {
	const userId = new mongoose.Types.ObjectId();
	const account = 200_000_000 + Number(nextId()) - 9_500_000_000;
	const steamId = String(FIRST_STEAM_ID + BigInt(account));
	await ProfileModel.create({
		name: `chooser${account}`,
		steamId,
		tradeUrl: `https://steamcommunity.com/tradeoffer/new/?partner=${account}&token=abcdEFGH`,
		userId,
	});
	return { steamId, userId };
}

async function ordered(way?: "bot" | "self", use = config) {
	const { steamId, userId } = await makeUser();
	const { order } = await createOrder(userId, { ...TWO_KEYS, way }, use);
	const orderId = order.id;
	return {
		bySelf: () => sendItMyself(userId, orderId, config),
		order,
		orderId,
		steamId,
		toBot: () => requestBotOffer(userId, orderId, config),
		userId,
	};
}

/** An order whose offer is on Steam. */
async function sent() {
	const made = await ordered("bot");
	const tradeOfferId = nextId();
	await claimOrderOffer(config);
	await recordOrderOfferSent({ orderId: made.orderId, tradeOfferId });
	return { ...made, tradeOfferId };
}

const pay = (orderId: string, tradeOfferId: string) =>
	fulfilOrder(
		{
			assetIds: [`${nextId()}1`, `${nextId()}1`],
			item: "keys",
			orderId,
			receivedAt: new Date(),
			source: "bot",
			tradeId: `9${tradeOfferId}`,
			tradeOfferId,
			tradeStatus: 3,
		},
		config
	);

const gemsOf = async (userId: mongoose.Types.ObjectId) =>
	(await getBalances(userId))?.gems ?? 0;
const offerOf = async (userId: mongoose.Types.ObjectId) =>
	(await getCurrentOrder(userId, config))?.botOffer;
const told = (recipientId: mongoose.Types.ObjectId) =>
	NotificationModel.countDocuments({ recipientId, type: "tradebot.offer" });

beforeAll(async () => {
	await mongoose.connect(process.env.TRADEBOT_TEST_DB ?? SERVER_TEST_DB_URL);
	await resetTestDatabase();
	await Promise.all(
		[
			KeyPaymentModel,
			KeyPaymentOrderModel,
			KeyTradeOfferModel,
			ProfileModel,
		].map((m) => m.init())
	);
	await StockModel.create([
		{ priceCents: 169, quantity: 10, type: "key" },
		{ priceCents: 4, quantity: 100, type: "refined" },
	]);
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

// A claim takes the oldest order of anyone.
beforeEach(async () => {
	await KeyPaymentOrderModel.deleteMany({});
});

describe("picked with the order", () => {
	test("I'll send it myself: the bot sends offers, but none for this order", async () => {
		const { order } = await ordered("self");
		expect(order.botOffer).toBeNull();
		expect(await claimOrderOffer(config)).toBeNull();
	});

	test("the bot, or no choice: it gets an offer when the bot sends them", async () => {
		for (const way of ["bot", undefined] as const) {
			// biome-ignore lint/performance/noAwaitInLoops: one case after the other
			const { order, orderId } = await ordered(way);
			expect(order.botOffer?.state).toBe("wanted");
			expect((await claimOrderOffer(config))?.orderId).toBe(orderId);
		}
		expect((await ordered("bot", off)).order.botOffer).toBeNull();
	});

	test.each([
		["keys for Titan+", { months: 12 }, "keys", 10],
		["keys for gems", TWO_KEYS, "keys", 2],
		[
			"metal for gems",
			{ amount: 5, give: "refined", want: "gems" },
			"refined",
			5,
		],
		[
			"metal for credits",
			{ amount: 8, give: "refined", want: "credits" },
			"refined",
			8,
		],
	] as const)("%s: both ways", async (_, request, give, count) => {
		const bySelf = await makeUser();
		const mine = await createOrder(
			bySelf.userId,
			{ ...request, way: "self" },
			yearly
		);
		expect(mine.order).toMatchObject({
			botOffer: null,
			give,
			itemCount: count,
		});
		expect(await claimOrderOffer(yearly)).toBeNull();

		const byBot = await makeUser();
		const { order } = await createOrder(
			byBot.userId,
			{ ...request, way: "bot" },
			yearly
		);
		expect(order.botOffer?.state).toBe("wanted");
		expect(await claimOrderOffer(yearly)).toMatchObject({
			count,
			give,
			orderId: order.id,
			steamId: byBot.steamId,
		});
	});
});

describe("switched on the open order", () => {
	test("from the code to the bot: the same order gets its one offer", async () => {
		const { order, orderId, toBot } = await ordered("self");
		const switched = await toBot();
		expect(switched).toMatchObject({
			botOffer: { state: "wanted" },
			code: order.code,
			id: orderId,
		});
		await toBot();
		expect((await claimOrderOffer(config))?.orderId).toBe(orderId);
		expect(await claimOrderOffer(config)).toBeNull();
	});

	test("to the code before the bot took it: no offer is made", async () => {
		const { bySelf, order, toBot } = await ordered("bot");
		const switched = await bySelf();
		expect(switched).toMatchObject({ botOffer: null, code: order.code });
		expect(await claimOrderOffer(config)).toBeNull();
		await toBot();
		expect(await claimOrderOffer(config)).not.toBeNull();
	});

	test("to the code while the bot is about to send: it does not leave", async () => {
		const { bySelf, orderId, userId } = await ordered("bot");
		await claimOrderOffer(config);
		expect((await bySelf()).botOffer?.state).toBe("cancelling");
		expect(await orderOfferReady(orderId, config)).toEqual({ ready: false });
		await releaseOrderOffer({ orderId, reason: "NOT_NEEDED" });
		expect(await offerOf(userId)).toBeNull();
		expect(await told(userId)).toBe(0);
	});

	test("it left in the same second: kept by number, taken back, not announced", async () => {
		const { bySelf, orderId, userId } = await ordered("bot");
		await claimOrderOffer(config);
		await bySelf();
		const tradeOfferId = nextId();
		await recordOrderOfferSent({ orderId, tradeOfferId });
		expect(await listOrderOffers(config)).toMatchObject([
			{ cancel: true, tradeOfferId },
		]);
		expect(await told(userId)).toBe(0);
	});

	test("to the code with an open offer: taken back, then the bot can send a new one", async () => {
		const { bySelf, orderId, toBot, tradeOfferId, userId } = await sent();
		expect((await bySelf()).botOffer?.state).toBe("cancelling");
		expect(await listOrderOffers(config)).toMatchObject([{ cancel: true }]);
		await releaseOrderOffer({
			orderId,
			reason: "STEAM_CANCELED",
			tradeOfferId,
		});
		expect(await offerOf(userId)).toBeNull();
		expect((await toBot()).botOffer).toMatchObject({
			reason: null,
			state: "wanted",
			tradeOfferId: null,
		});
		expect((await claimOrderOffer(config))?.orderId).toBe(orderId);
	});

	test("and back before the bot took it away: the open offer stays", async () => {
		const { bySelf, toBot, tradeOfferId } = await sent();
		await bySelf();
		expect((await toBot()).botOffer).toMatchObject({
			state: "sent",
			tradeOfferId,
		});
		expect(await listOrderOffers(config)).toMatchObject([{ cancel: false }]);
	});

	test("only the player's own order, and only while it waits", async () => {
		const { bySelf, orderId, userId } = await sent();
		const stranger = await makeUser();
		await expect(
			sendItMyself(stranger.userId, orderId, config)
		).rejects.toMatchObject({ code: "ORDER_NOT_FOUND", status: 404 });
		await cancelOrder(userId, orderId, config);
		await expect(bySelf()).rejects.toMatchObject({
			code: "ORDER_NOT_PENDING",
			status: 409,
		});
	});
});

describe("never paid twice", () => {
	test("the offer accepted in the second of the switch pays the order", async () => {
		const { bySelf, orderId, steamId, tradeOfferId, userId } = await sent();
		await bySelf();
		expect(await claimSentOffer({ orderId, tradeOfferId })).toEqual({
			result: "claimed",
		});
		// The code came too late: the order is taken.
		await expect(
			claimOrder({ orderId, partner: steamId, tradeOfferId: nextId() })
		).rejects.toMatchObject({ code: "ORDER_NOT_CLAIMABLE", status: 409 });
		await pay(orderId, tradeOfferId);
		expect(await gemsOf(userId)).toBe(PAYS);
	});

	test("both ways at once: one pays, staff see the other", async () => {
		const { bySelf, orderId, steamId, tradeOfferId, userId } = await sent();
		await bySelf();
		const byCode = nextId();
		const both = await Promise.allSettled([
			claimOrder({ orderId, partner: steamId, tradeOfferId: byCode }),
			claimSentOffer({ orderId, tradeOfferId }),
		]);
		expect(both.some((r) => r.status === "fulfilled")).toBe(true);
		const order = await KeyPaymentOrderModel.findById(orderId).lean();
		const paidWith = order?.tradeOfferId ?? "";
		expect([byCode, tradeOfferId]).toContain(paidWith);
		await pay(orderId, paidWith);
		if (paidWith === byCode) {
			expect(await claimSentOffer({ orderId, tradeOfferId })).toEqual({
				result: "extra",
			});
		} else {
			await expect(
				claimOrder({ orderId, partner: steamId, tradeOfferId: byCode })
			).rejects.toMatchObject({ code: "ORDER_NOT_CLAIMABLE" });
		}
		expect(await gemsOf(userId)).toBe(PAYS);
		expect(await KeyPaymentModel.countDocuments({ orderId })).toBe(1);
	});

	test("accepted after staff closed the order: staff check it, not called a second payment", async () => {
		const { orderId, tradeOfferId, userId } = await sent();
		const staff = new mongoose.Types.ObjectId();
		await adminFailOrder(orderId, staff, "Closed by staff", config);
		expect(await claimSentOffer({ orderId, tradeOfferId })).toEqual({
			result: "extra",
		});
		expect(await offerOf(userId)).toMatchObject({
			reason: "PAID_LATE",
			state: "extra",
		});
		expect(await KeyPaymentModel.countDocuments({ orderId })).toBe(0);
	});

	test("staff cannot close it while the accepted offer is not settled", async () => {
		const { orderId, tradeOfferId, userId } = await sent();
		await claimSentOffer({ orderId, tradeOfferId });
		const close = () =>
			adminFailOrder(
				orderId,
				new mongoose.Types.ObjectId(),
				"Closed by staff",
				config
			);
		await expect(close()).rejects.toMatchObject({
			code: "BOT_OFFER_ACCEPTED",
			status: 409,
		});
		// The bot still looks at the trade, and the items pay the order.
		expect(await listUnfulfilled()).toMatchObject([
			{ id: orderId, status: "accepted", tradeOfferId },
		]);
		await pay(orderId, tradeOfferId);
		expect(await gemsOf(userId)).toBe(PAYS);
	});

	test("after the trade failed on Steam staff can close it", async () => {
		const { orderId, tradeOfferId } = await sent();
		await claimSentOffer({ orderId, tradeOfferId });
		await releaseOrder({ orderId, reason: "TRADE_FAILED", tradeOfferId });
		const closed = await adminFailOrder(
			orderId,
			new mongoose.Types.ObjectId(),
			"Closed by staff",
			config
		);
		expect(closed.status).toBe("failed");
	});

	test("an order of my own way is paid with the code", async () => {
		const { orderId, steamId, userId } = await ordered("self");
		const byCode = nextId();
		await claimOrder({ orderId, partner: steamId, tradeOfferId: byCode });
		await pay(orderId, byCode);
		expect(await gemsOf(userId)).toBe(PAYS);
		await expect(sendItMyself(userId, orderId, config)).rejects.toMatchObject({
			code: "ORDER_NOT_PENDING",
		});
	});
});

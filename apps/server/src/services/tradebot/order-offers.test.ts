// The trade offer the bot sends for an order: handed out once, never two at a
// time, and an accepted one always pays, also when the order was cancelled or
// ran out in the same second. With the switch off the code way is all there is.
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
	TradeBotHeartbeatModel,
} from "@hype/db";
import { getBalances } from "@hype/db/lib/wallet";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";
import { setDefaultSteamReader } from "../tf2/steam/default-reader";
import {
	createFakeSteam,
	fakeSteamReader,
	steamItem,
} from "../tf2/steam/testing/fake-steam";
import { backpackFor } from "./backpack-check";
import { claimOrder, releaseOrder } from "./bot-orders";
import { botStatus, recordHeartbeat } from "./bot-status";
import { type TradebotConfig, tradebotConfigFromEnv } from "./config";
import { type FulfilInput, fulfilOrder } from "./fulfil";
import {
	claimOrderOffer,
	claimSentOffer,
	listOrderOffers,
	orderOfferReady,
	orderOfOffer,
	recordOrderOfferSent,
	releaseOrderOffer,
} from "./order-offers";
import { requestBotOffer } from "./order-way";
import {
	cancelOrder,
	createOrder,
	expireStaleOrders,
	getCurrentOrder,
} from "./orders";
import { listTradeCases } from "./trade-cases";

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

/** SteamID64 of the account number 0. */
const FIRST_STEAM_ID = 76_561_197_960_265_728n;
const TOKEN = "abcdEFGH";
const LATER_MS = 6 * 3_600_000;
const DAY_MS = 24 * 3_600_000;
const PAYS = 76_050; // two keys at the prices below

let seq = 0;
const nextId = () => {
	seq += 1;
	return String(8_500_000_000 + seq);
};

const tradeUrlOf = (steamId: string) =>
	`https://steamcommunity.com/tradeoffer/new/?partner=${BigInt(steamId) - FIRST_STEAM_ID}&token=${TOKEN}`;

async function makeUser(tradeUrl?: string) {
	const userId = new mongoose.Types.ObjectId();
	const steamId = String(FIRST_STEAM_ID + BigInt(nextId()) - 8_400_000_000n);
	await ProfileModel.create({
		name: `trader${steamId}`,
		steamId,
		tradeUrl: tradeUrl ?? tradeUrlOf(steamId),
		userId,
	});
	return { steamId, userId };
}

const TWO_KEYS = { amount: 2, give: "keys", want: "gems" } as const;

async function ordered(use = config) {
	const user = await makeUser();
	const { order } = await createOrder(user.userId, TWO_KEYS, use);
	return { order, orderId: order.id, user };
}

/** An order whose offer is on Steam. */
async function sent() {
	const made = await ordered();
	const tradeOfferId = nextId();
	await claimOrderOffer(config);
	await recordOrderOfferSent({ orderId: made.orderId, tradeOfferId });
	return { ...made, tradeOfferId };
}

const fulfilWith = (orderId: string, tradeOfferId: string): FulfilInput => ({
	assetIds: [`${nextId()}1`, `${nextId()}1`],
	item: "keys",
	orderId,
	receivedAt: new Date(),
	source: "bot",
	tradeId: `9${tradeOfferId}`,
	tradeOfferId,
	tradeStatus: 3,
});

const gemsOf = async (userId: mongoose.Types.ObjectId) =>
	(await getBalances(userId))?.gems ?? 0;
const offerOf = async (userId: mongoose.Types.ObjectId) =>
	(await getCurrentOrder(userId, config))?.botOffer;

const steam = createFakeSteam();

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
	setDefaultSteamReader(fakeSteamReader(steam));
}, 60_000);

afterAll(async () => {
	setDefaultSteamReader(null);
	await clearTestDatabase();
	await mongoose.disconnect();
});

// A claim takes the oldest order of anyone.
beforeEach(async () => {
	await KeyPaymentOrderModel.deleteMany({});
});

describe("the switch", () => {
	test("is off by default: orders are paid with the code only", async () => {
		expect(tradebotConfigFromEnv({}).orderOffers?.enabled).toBe(false);
		const { order, orderId, user } = await ordered(off);
		expect(order.botOffer).toBeNull();
		expect(await claimOrderOffer(off)).toBeNull();
		await expect(
			requestBotOffer(user.userId, orderId, off)
		).rejects.toMatchObject({ code: "BOT_OFFERS_OFF", status: 503 });
		// Also not for an order from before, once it is switched on.
		expect(await claimOrderOffer(config)).toBeNull();
	});

	test("switched off again: nothing new, and open offers are taken back", async () => {
		await sent();
		await ordered();
		expect(await claimOrderOffer(off)).toBeNull();
		expect(await listOrderOffers(config)).toMatchObject([{ cancel: false }]);
		expect(await listOrderOffers(off)).toMatchObject([{ cancel: true }]);
	});

	test("the bot must say that it sends offers", async () => {
		const checked = { ...config, heartbeatMaxAgeMs: 60_000 };
		const beat = { healthy: true, instanceId: "one", paused: false };
		await recordHeartbeat(beat);
		expect(await botStatus(checked)).toEqual({
			offersOff: "off",
			online: true,
			sendsOffers: false,
		});
		expect((await ordered(checked)).order.botOffer).toBeNull();
		await recordHeartbeat({ ...beat, orderOffers: true });
		expect((await botStatus(checked)).sendsOffers).toBe(true);
		expect((await botStatus({ ...checked, ...off })).sendsOffers).toBe(false);
		await recordHeartbeat({ ...beat, orderOffers: true, paused: true });
		expect((await botStatus(checked)).sendsOffers).toBe(false);
		await TradeBotHeartbeatModel.deleteMany({});
	});
});

describe("handing an order to the bot", () => {
	test("once, with exactly what to ask for", async () => {
		const { order, orderId, user } = await ordered();
		expect(order.botOffer?.state).toBe("wanted");
		const claims = await Promise.all(
			Array.from({ length: 5 }, () => claimOrderOffer(config))
		);
		expect(claims.filter(Boolean)).toEqual([
			expect.objectContaining({
				count: 2,
				give: "keys",
				message: `titan.tf order ${order.code}`,
				orderId,
				steamId: user.steamId,
				token: TOKEN,
			}),
		]);
		expect((await offerOf(user.userId))?.state).toBe("sending");
		expect(await orderOfferReady(orderId, config)).toEqual({ ready: true });
		expect(await orderOfferReady(orderId, off)).toEqual({ ready: false });
		// The bot's wait for an unanswered send starts here, not at the claim.
		const later = new Date(Date.now() + 60_000);
		await orderOfferReady(orderId, config, later);
		expect(await listOrderOffers(config)).toMatchObject([
			{ claimedAt: later.toISOString() },
		]);
	});

	test("not without the player's own trade link: they can save it and ask", async () => {
		for (const tradeUrl of ["", tradeUrlOf("76561198000000009")]) {
			// biome-ignore lint/performance/noAwaitInLoops: one case after the other
			const refused = await makeUser(tradeUrl);
			await expect(
				createOrder(refused.userId, TWO_KEYS, config)
			).rejects.toMatchObject({ code: "TRADE_URL_REQUIRED", status: 400 });
			// Placed before the bot sent offers, and the link has changed since.
			const { order, orderId, user } = await ordered(off);
			expect(order.botOffer).toBeNull();
			await ProfileModel.updateOne(
				{ userId: user.userId },
				{ $set: { tradeUrl } }
			);
			await expect(
				requestBotOffer(user.userId, orderId, config)
			).rejects.toMatchObject({ code: "NO_TRADE_LINK", status: 409 });
			await ProfileModel.updateOne(
				{ userId: user.userId },
				{ $set: { tradeUrl: tradeUrlOf(user.steamId) } }
			);
			const asked = await requestBotOffer(user.userId, orderId, config);
			expect(asked.botOffer?.state).toBe("wanted");
		}
	});

	test("the link was removed since: the player reads why there is no offer", async () => {
		const { user } = await ordered();
		await ProfileModel.updateOne(
			{ userId: user.userId },
			{ $set: { tradeUrl: "" } }
		);
		expect(await claimOrderOffer(config)).toBeNull();
		expect(await offerOf(user.userId)).toMatchObject({
			message: expect.stringContaining("trade link"),
			reason: "NO_TRADE_LINK",
			state: "failed",
		});
	});

	test("a closed order is not handed out, and not sent when it closes on the way", async () => {
		const first = await ordered();
		await cancelOrder(first.user.userId, first.orderId, config);
		expect(await claimOrderOffer(config)).toBeNull();
		const second = await ordered();
		await claimOrderOffer(config);
		await cancelOrder(second.user.userId, second.orderId, config);
		expect(await orderOfferReady(second.orderId, config)).toEqual({
			ready: false,
		});
	});
});

describe("one offer at a time", () => {
	test("the first number stays; another one is taken back, but known", async () => {
		const { orderId, tradeOfferId, user } = await sent();
		const again = { orderId, tradeOfferId };
		expect(await recordOrderOfferSent(again)).toEqual({ keep: true });
		const second = nextId();
		expect(
			await recordOrderOfferSent({ orderId, tradeOfferId: second })
		).toEqual({ keep: false });
		expect(await orderOfOffer(second)).toEqual({ orderId });
		expect(await orderOfOffer("1")).toEqual({ orderId: null });
		expect(await offerOf(user.userId)).toMatchObject({
			state: "sent",
			tradeOfferId,
		});
		expect(
			await NotificationModel.countDocuments({
				recipientId: user.userId,
				type: "tradebot.offer",
			})
		).toBe(1);
	});

	test("a number of another order is refused", async () => {
		const { tradeOfferId } = await sent();
		const other = await ordered();
		await claimOrderOffer(config);
		await expect(
			recordOrderOfferSent({ orderId: other.orderId, tradeOfferId })
		).rejects.toMatchObject({ code: "OFFER_ORDER_MISMATCH", status: 409 });
	});

	test("a double click never makes a second offer", async () => {
		const { orderId, tradeOfferId, user } = await sent();
		const ask = () => requestBotOffer(user.userId, orderId, config);
		expect((await ask()).botOffer).toMatchObject({
			state: "sent",
			tradeOfferId,
		});
		expect(await claimOrderOffer(config)).toBeNull();

		await releaseOrderOffer({
			orderId,
			reason: "STEAM_DECLINED",
			tradeOfferId,
		});
		await Promise.all([ask(), ask()]);
		const claims = await Promise.all([
			claimOrderOffer(config),
			claimOrderOffer(config),
		]);
		expect(claims.filter(Boolean)).toHaveLength(1);
	});

	test("only for the player's own open order", async () => {
		const { orderId, user } = await sent();
		const stranger = await makeUser();
		await expect(
			requestBotOffer(stranger.userId, orderId, config)
		).rejects.toMatchObject({ status: 404 });
		await cancelOrder(user.userId, orderId, config);
		await expect(
			requestBotOffer(user.userId, orderId, config)
		).rejects.toMatchObject({ code: "ORDER_NOT_PENDING", status: 409 });
	});
});

describe("how it ends", () => {
	test("accepted: the order is paid with this offer, once", async () => {
		const { orderId, tradeOfferId, user } = await sent();
		const ref = { orderId, tradeOfferId };
		expect(await claimSentOffer(ref)).toEqual({ result: "claimed" });
		expect(await claimSentOffer(ref)).toEqual({ result: "claimed" });
		expect(await listOrderOffers(config)).toEqual([]);
		const fulfil = fulfilWith(orderId, tradeOfferId);
		expect((await fulfilOrder(fulfil, config)).duplicate).toBe(false);
		expect((await fulfilOrder(fulfil, config)).duplicate).toBe(true);
		expect(await claimSentOffer(ref)).toEqual({ result: "claimed" });
		expect(await gemsOf(user.userId)).toBe(PAYS);
	});

	test("an offer the bot did not send for the order pays nothing", async () => {
		const { orderId } = await sent();
		await expect(
			claimSentOffer({ orderId, tradeOfferId: nextId() })
		).rejects.toMatchObject({ code: "OFFER_NOT_FOUND", status: 404 });
	});

	test.each([
		["STEAM_DECLINED", "closed"],
		["STEAM_EXPIRED", "closed"],
	])("%s: the player reads it and can ask again", async (reason, state) => {
		const { orderId, tradeOfferId, user } = await sent();
		const other = { orderId, reason, tradeOfferId: nextId() };
		expect(await releaseOrderOffer(other)).toEqual({ released: false });
		await releaseOrderOffer({ orderId, reason, tradeOfferId });
		const offer = await offerOf(user.userId);
		expect(offer).toMatchObject({ reason, state });
		expect(offer?.message).toBeTruthy();
		const asked = await requestBotOffer(user.userId, orderId, config);
		expect(asked.botOffer).toMatchObject({
			reason: null,
			state: "wanted",
			tradeOfferId: null,
		});
	});

	test.each(["cancelled", "expired"])(
		"the order was %s in the same second: the payment counts",
		async (how) => {
			const { orderId, tradeOfferId, user } = await sent();
			if (how === "cancelled") {
				const order = await cancelOrder(user.userId, orderId, config);
				expect(order.botOffer?.state).toBe("cancelling");
			} else {
				await expireStaleOrders(new Date(Date.now() + LATER_MS));
			}
			expect(await listOrderOffers(config)).toMatchObject([
				{ cancel: true, tradeOfferId },
			]);
			expect(await claimSentOffer({ orderId, tradeOfferId })).toEqual({
				result: "claimed",
			});
			await fulfilOrder(fulfilWith(orderId, tradeOfferId), config);
			expect(await gemsOf(user.userId)).toBe(PAYS);
		}
	);

	test("accepted more than a day after the order ran out: staff decide", async () => {
		const { order, orderId, tradeOfferId, user } = await sent();
		const ref = { orderId, tradeOfferId };
		const late = new Date(Date.parse(order.expiresAt) + DAY_MS + 1000);
		await expireStaleOrders(late);
		expect(await claimSentOffer(ref, late)).toEqual({ result: "extra" });
		expect(await gemsOf(user.userId)).toBe(0);
		expect((await listTradeCases("held")).cases).toMatchObject([
			{ orderId, reason: "PAID_LATE", status: "expired", tradeOfferId },
		]);
	});

	test("paid with the code and with the bot's offer: one pays, staff see the other", async () => {
		const { orderId, tradeOfferId, user } = await sent();
		const ref = { orderId, tradeOfferId };
		const byCode = nextId();
		await claimOrder({ orderId, partner: user.steamId, tradeOfferId: byCode });
		expect(await listOrderOffers(config)).toMatchObject([{ cancel: true }]);
		expect(await claimSentOffer(ref)).toEqual({ result: "wait" });
		await fulfilOrder(fulfilWith(orderId, byCode), config);
		expect(await claimSentOffer(ref)).toEqual({ result: "extra" });
		expect(await claimSentOffer(ref)).toEqual({ result: "extra" });
		expect(await gemsOf(user.userId)).toBe(PAYS);
		expect(await offerOf(user.userId)).toMatchObject({
			reason: "EXTRA_PAYMENT",
			state: "extra",
		});
		const { cases } = await listTradeCases("held");
		expect(cases).toMatchObject([
			{ orderId, reason: "EXTRA_PAYMENT", tradeOfferId },
		]);
		expect(
			await NotificationModel.countDocuments({
				recipientId: user.userId,
				title: "You paid twice",
			})
		).toBe(1);
	});

	test("Steam undid the trade: it pays nothing later either", async () => {
		const { orderId, tradeOfferId, user } = await sent();
		const ref = { orderId, tradeOfferId };
		await claimSentOffer(ref);
		await releaseOrder({ ...ref, reason: "STEAM_INVALID_ITEMS" });
		expect(await claimSentOffer(ref)).toEqual({ result: "released" });
		expect(await gemsOf(user.userId)).toBe(0);
		expect((await getCurrentOrder(user.userId, config))?.status).toBe(
			"pending"
		);
	});
});

describe("the backpack before an order", () => {
	test("counts the keys and metal that can be traded", async () => {
		const { steamId, userId } = await makeUser();
		steam.setBackpack(steamId, [
			steamItem({ defindex: 5021, id: 1 }),
			{ ...steamItem({ defindex: 5021, id: 2 }), flag_cannot_trade: true },
			steamItem({ defindex: 5002, id: 3 }),
			steamItem({ defindex: 5002, id: 4 }),
			steamItem({ defindex: 378, id: 5 }),
		]);
		expect(await backpackFor(userId)).toEqual({
			keys: 1,
			refined: 2,
			status: "ok",
		});
	});

	test("a private one is told; Steam not answering is only unknown", async () => {
		const closed = await makeUser();
		steam.setPrivate(closed.steamId);
		expect((await backpackFor(closed.userId)).status).toBe("private");
		const { userId } = await makeUser();
		steam.failNext({ status: 503 }, { status: 503 }, { status: 503 });
		expect(await backpackFor(userId)).toEqual({
			keys: 0,
			refined: 0,
			status: "unknown",
		});
	});
});

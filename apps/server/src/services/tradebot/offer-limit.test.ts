// At most so many of the bot's offers are open at once (#1849): the others are
// paid with the code, and the next one leaves when a place is free.
import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";

import {
	KeyPaymentOrderModel,
	mongoose,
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
import { claimOrder } from "./bot-orders";
import { botStatus, recordHeartbeat } from "./bot-status";
import {
	publicConfig,
	type TradebotConfig,
	tradebotConfigFromEnv,
} from "./config";
import { fulfilOrder } from "./fulfil";
import {
	claimOrderOffer,
	claimSentOffer,
	listOrderOffers,
	recordOrderOfferSent,
	releaseOrderOffer,
} from "./order-offers";
import { requestBotOffer, sendItMyself } from "./order-way";
import { createOrder } from "./orders";

const one: TradebotConfig = {
	...tradebotConfigFromEnv({}),
	botSteamId: "76561198000000001",
	enabled: true,
	heartbeatMaxAgeMs: null,
	maxBotFulfilsPerHour: 10_000,
	orderOffers: { enabled: true, maxOpen: 1 },
};
const off: TradebotConfig = {
	...one,
	orderOffers: { enabled: false, maxOpen: 1 },
};
const PAYS = 76_050; // two keys at the prices below

/** SteamID64 of the account number 0. */
const FIRST_STEAM_ID = 76_561_197_960_265_728n;
let account = 210_000_000;

async function ordered() {
	account += 1;
	const userId = new mongoose.Types.ObjectId();
	const steamId = String(FIRST_STEAM_ID + BigInt(account));
	await ProfileModel.create({
		name: `limited${account}`,
		steamId,
		tradeUrl: `https://steamcommunity.com/tradeoffer/new/?partner=${account}&token=abcdEFGH`,
		userId,
	});
	const { order } = await createOrder(
		userId,
		{ amount: 2, give: "keys", want: "gems", way: "bot" },
		one
	);
	return { order, orderId: order.id, steamId, userId };
}

/** An order whose offer is on Steam. */
async function sent(tradeOfferId: string) {
	const made = await ordered();
	await claimOrderOffer(one);
	await recordOrderOfferSent({ orderId: made.orderId, tradeOfferId });
	return made;
}

const pay = (orderId: string, tradeOfferId: string, config = one) =>
	fulfilOrder(
		{
			assetIds: [`${tradeOfferId}1`, `${tradeOfferId}2`],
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

/** Both orders wait for an offer, as when they were placed in the same moment. */
async function twoWaiting() {
	const [first, second] = [await ordered(), await ordered()];
	await KeyPaymentOrderModel.updateOne(
		{ _id: second.orderId },
		{ $set: { "botOffer.state": "wanted" } }
	);
	return { first, second };
}

beforeAll(async () => {
	await mongoose.connect(process.env.TRADEBOT_TEST_DB ?? SERVER_TEST_DB_URL);
	await resetTestDatabase();
	await Promise.all([KeyPaymentOrderModel, ProfileModel].map((m) => m.init()));
	await StockModel.create([
		{ priceCents: 169, quantity: 10, type: "key" },
		{ priceCents: 4, quantity: 100, type: "refined" },
	]);
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

beforeEach(async () => {
	await KeyPaymentOrderModel.deleteMany({});
});

test("one at a time unless the server says more", () => {
	expect(tradebotConfigFromEnv({}).orderOffers).toEqual({
		enabled: false,
		maxOpen: 1,
	});
	expect(
		tradebotConfigFromEnv({ TRADEBOT_ORDER_OFFERS_MAX_OPEN: 5 }).orderOffers
			?.maxOpen
	).toBe(5);
});

test.each([undefined, Number.NaN])(
	"a limit of %p is one, never none",
	async (maxOpen) => {
		const unclear = { ...one, orderOffers: { enabled: true, maxOpen } };
		await twoWaiting();
		expect(await claimOrderOffer(unclear)).not.toBeNull();
		expect(await claimOrderOffer(unclear)).toBeNull();
		expect((await botStatus(unclear)).sendsOffers).toBe(false);
	}
);

test("while one is open, the next order uses the code; then the bot sends again", async () => {
	const first = await ordered();
	expect(first.order.botOffer?.state).toBe("wanted");
	expect((await botStatus(one)).sendsOffers).toBe(false);
	await claimOrderOffer(one);
	await recordOrderOfferSent({ orderId: first.orderId, tradeOfferId: "7001" });

	const second = await ordered();
	expect(second.order.botOffer).toBeNull();
	await expect(
		requestBotOffer(second.userId, second.orderId, one)
	).rejects.toMatchObject({ code: "BOT_OFFERS_OFF", status: 503 });

	await releaseOrderOffer({
		orderId: first.orderId,
		reason: "STEAM_DECLINED",
		tradeOfferId: "7001",
	});
	expect((await botStatus(one)).sendsOffers).toBe(true);
	await requestBotOffer(second.userId, second.orderId, one);
	expect((await claimOrderOffer(one))?.orderId).toBe(second.orderId);
});

test("the page is told why the bot sends no offer", async () => {
	const why = async (config: TradebotConfig, orderId?: string) =>
		(await botStatus(config, new Date(), orderId)).offersOff;
	expect(await why(one)).toBeNull();
	expect(await why(off)).toBe("off");

	const waiting = await sent("7401");
	expect(await why(one)).toBe("busy");
	expect(await why(one, waiting.orderId)).toBeNull();

	const checked = { ...one, heartbeatMaxAgeMs: 60_000 };
	const beat = { healthy: true, instanceId: "why", orderOffers: true };
	await recordHeartbeat({ ...beat, paused: true });
	expect(await why(checked)).toBe("offline");
	await recordHeartbeat({ ...beat, orderOffers: false, paused: false });
	expect(await why(checked)).toBe("off");
	await TradeBotHeartbeatModel.deleteMany({});

	expect(publicConfig(one, true, "busy")).toMatchObject({
		botOffersOff: "busy",
		botSendsOffers: false,
	});
	expect(publicConfig(one, true, null)).toMatchObject({
		botOffersOff: null,
		botSendsOffers: true,
	});
	// The site's switch wins, whatever the bot says.
	expect(publicConfig(off, true, null)).toMatchObject({
		botOffersOff: "off",
		botSendsOffers: false,
	});
});

test("two orders placed in the same second: only one offer leaves", async () => {
	const { first } = await twoWaiting();
	expect((await claimOrderOffer(one))?.orderId).toBe(first.orderId);
	expect(await claimOrderOffer(one)).toBeNull();
});

test("two calls in the same moment never take two orders", async () => {
	for (let round = 0; round < 10; round += 1) {
		// biome-ignore lint/performance/noAwaitInLoops: one round after the other
		await KeyPaymentOrderModel.deleteMany({});
		await twoWaiting();
		const jobs = await Promise.all([
			claimOrderOffer(one),
			claimOrderOffer(one),
		]);
		const taken = jobs.filter(Boolean).length;
		expect(taken).toBeLessThanOrEqual(1);
		// An order put back is still waiting, so the next call takes one.
		expect(Boolean(await claimOrderOffer(one))).toBe(taken === 0);
		expect(await listOrderOffers(one)).toHaveLength(1);
	}
});

test("an accepted offer keeps its place until the order is paid", async () => {
	const { orderId, userId } = await sent("7101");
	await claimSentOffer({ orderId, tradeOfferId: "7101" });
	expect(await listOrderOffers(one)).toEqual([]);
	expect((await botStatus(one)).sendsOffers).toBe(false);
	await KeyPaymentOrderModel.updateOne(
		{ _id: orderId },
		{ $set: { status: "held" } }
	);
	expect((await botStatus(one)).sendsOffers).toBe(false);
	await KeyPaymentOrderModel.updateOne(
		{ _id: orderId },
		{ $set: { status: "accepted" } }
	);
	await pay(orderId, "7101");
	expect(await gemsOf(userId)).toBe(PAYS);
	expect((await botStatus(one)).sendsOffers).toBe(true);
});

test("an order is claimed and paid with the code while the limit is full", async () => {
	await sent("7201");
	const { orderId, steamId, userId } = await ordered();
	await claimOrder({ orderId, partner: steamId, tradeOfferId: "7202" });
	await pay(orderId, "7202");
	expect(await gemsOf(userId)).toBe(PAYS);
	expect(await listOrderOffers(one)).toHaveLength(1);
});

test("switched off: the open offer is taken back, an accepted one is still paid", async () => {
	const { orderId, userId } = await sent("7301");
	expect(await listOrderOffers(off)).toMatchObject([{ cancel: true }]);
	await claimSentOffer({ orderId, tradeOfferId: "7301" });
	expect(await claimOrderOffer(off)).toBeNull();
	await pay(orderId, "7301", off);
	expect(await gemsOf(userId)).toBe(PAYS);
});

test("an order never stands in its own way, and one paid with the code takes no place", async () => {
	const first = await ordered();
	await sendItMyself(first.userId, first.orderId, one);
	expect((await botStatus(one)).sendsOffers).toBe(true);
	expect(
		(await requestBotOffer(first.userId, first.orderId, one)).botOffer?.state
	).toBe("wanted");
	await claimOrderOffer(one);
	expect(
		(await requestBotOffer(first.userId, first.orderId, one)).botOffer?.state
	).toBe("sending");
});

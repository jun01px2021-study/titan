// The API goes away between the player's yes on Steam and the credit (a site
// release, a crash). The real bot code talks to the real API over HTTP here;
// only Steam is a fake. However it goes, the order is paid exactly once.
import {
	afterAll,
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import { createHash } from "node:crypto";
import { serve } from "bun";

import { BackendClient } from "../../../trade-bot/src/backend";
import { OrderOfferSender } from "../../../trade-bot/src/order-offers";
import { OfferProcessor } from "../../../trade-bot/src/processor";
import { OfferState } from "../../../trade-bot/src/validator";
import { FakeOrderSteam } from "../../../trade-bot/test/fake-order-offers";
import {
	captureLogger,
	FakeSteam,
	keys,
	offer,
} from "../../../trade-bot/test/fixtures";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../testing/db";

const TOKEN = "bot-token-for-outage-tests-0123456789abcdef";
const HMAC = "hmac-secret-for-outage-tests-0123456789abcdef";
process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
process.env.TRADEBOT_ENABLED = "true";
process.env.TRADEBOT_ORDER_OFFERS_ENABLED = "true";
process.env.TRADEBOT_API_TOKEN_SHA256 = createHash("sha256")
	.update(TOKEN)
	.digest("hex");
process.env.TRADEBOT_HMAC_SECRET = HMAC;
process.env.TRADEBOT_BOT_STEAMID = "76561198000000001";
process.env.TRADEBOT_TRADE_URL =
	"https://steamcommunity.com/tradeoffer/new/?partner=39734273&token=abcdEFGH";

const {
	KeyPaymentModel,
	KeyPaymentOrderModel,
	KeyTradeOfferModel,
	mongoose,
	ProfileModel,
	StockModel,
	TradeBotNonceModel,
} = await import("@hype/db");
const { getBalances } = await import("@hype/db/lib/wallet");
const { createApp } = await import("../app");
const { tradebotConfigFromEnv } = await import("../services/tradebot/config");
const { createOrder } = await import("../services/tradebot/orders");
const { setDefaultSteamReader } = await import(
	"../services/tf2/steam/default-reader"
);
const { createFakeSteam, fakeSteamReader } = await import(
	"../services/tf2/steam/testing/fake-steam"
);

const config = {
	...tradebotConfigFromEnv({}),
	botSteamId: "76561198000000001",
	enabled: true,
	heartbeatMaxAgeMs: null,
	orderOffers: { enabled: true, maxOpen: 1 },
};
const FIRST_STEAM_ID = 76_561_197_960_265_728n;
const PAYS = 76_050; // two keys at the prices below
const FULFIL = "/api/tradebot/bot/fulfil";

/** The API on one address, as the bot sees it. */
function makeApi() {
	const app = createApp();
	const state = {
		/** What becomes of the next report of a complete trade. */
		dies: null as null | "after" | "before",
		fulfils: 0,
		port: 0,
		server: null as null | ReturnType<typeof serve>,
		stopping: Promise.resolve(),
	};
	/** Cuts every open connection, like a process that is killed. */
	const stop = () => {
		const { server } = state;
		state.server = null;
		if (server) {
			state.stopping = server.stop(true);
		}
		return state.stopping;
	};
	const start = async () => {
		await state.stopping;
		if (state.server) {
			return;
		}
		state.server = serve({
			async fetch(req, server) {
				if (new URL(req.url).pathname !== FULFIL) {
					return app.fetch(req, server);
				}
				state.fulfils += 1;
				const { dies } = state;
				state.dies = null;
				if (dies === "before") {
					stop();
					return new Response(null, { status: 503 });
				}
				const res = await app.fetch(req, server);
				if (dies === "after") {
					stop();
				}
				return res;
			},
			hostname: "127.0.0.1",
			port: state.port,
		});
		state.port = state.server.port ?? 0;
	};
	return { start, state, stop };
}

const api = makeApi();
const orderSteam = new FakeOrderSteam();
const tradeSteam = new FakeSteam();

/** The bot after a start: it remembers nothing of the one before. */
function startBot(whileItWaits = () => Promise.resolve()) {
	const { logger } = captureLogger();
	const alerts: string[] = [];
	const backend = new BackendClient({
		baseUrl: `http://127.0.0.1:${api.state.port}`,
		hmacSecret: HMAC,
		token: TOKEN,
	});
	const shared = {
		alert: (event: string) => {
			alerts.push(event);
		},
		logger,
		retryBaseMs: 1,
		sleep: whileItWaits,
	};
	const processor = new OfferProcessor({
		...shared,
		acceptWaitMs: 0,
		backend,
		escrowPolicy: "decline",
		steam: tradeSteam,
	});
	let paying = Promise.resolve();
	const sender = new OrderOfferSender({
		...shared,
		backend: backend.orderOffers,
		enabled: true,
		onAccepted: (order) => {
			paying = processor.payAccepted(order);
		},
		steam: orderSteam,
	});
	/** One look at the bot's own offers, and the payment it leads to. */
	const look = async () => {
		await sender.tick();
		await paying;
	};
	return { alerts, look, processor };
}

let players = 0;

/** An order whose offer the bot has sent. */
async function sentOrder(bot: ReturnType<typeof startBot>) {
	players += 1;
	orderSteam.pack = keys(5); // an item can pay only once
	const account = 8_600_000 + players;
	const userId = new mongoose.Types.ObjectId();
	const steamId = String(FIRST_STEAM_ID + BigInt(account));
	await ProfileModel.create({
		name: `trader${account}`,
		steamId,
		tradeUrl: `https://steamcommunity.com/tradeoffer/new/?partner=${account}&token=abcdEFGH`,
		userId,
	});
	const { order } = await createOrder(
		userId,
		{ amount: 2, give: "keys", want: "gems" },
		config
	);
	await bot.look();
	const row = await KeyPaymentOrderModel.findById(order.id).lean();
	const offerId = row?.botOffer?.tradeOfferId ?? "";
	expect(row?.botOffer?.state).toBe("sent");
	return { offerId, orderId: order.id, steamId, userId };
}

type Sent = Awaited<ReturnType<typeof sentOrder>>;

/** The player accepts on Steam, and the trade is complete at once. */
function playerAccepts({ offerId, steamId }: Sent) {
	orderSteam.set(offerId, OfferState.Accepted);
	tradeSteam.add(
		offer({
			id: offerId,
			isOurOffer: true,
			itemsToReceive: orderSteam.offers.get(offerId)?.itemsToReceive ?? [],
			partner: steamId,
			state: OfferState.Accepted,
		})
	);
}

const statusOf = async ({ orderId }: Sent) =>
	(await KeyPaymentOrderModel.findById(orderId).lean())?.status;

async function expectPaid(sent: Sent, times: 0 | 1) {
	const { orderId, userId } = sent;
	expect(await KeyPaymentModel.countDocuments({ orderId })).toBe(times);
	expect((await getBalances(userId))?.gems ?? 0).toBe(times * PAYS);
}

/** Nothing the bot does later pays again, also not after its own restart. */
async function expectPaidForGood(sent: Sent, bot: ReturnType<typeof startBot>) {
	await expectPaid(sent, 1);
	expect(await statusOf(sent)).toBe("fulfilled");
	await bot.look();
	await bot.processor.reconcile();
	const next = startBot();
	await next.look();
	await next.processor.reconcile();
	await expectPaid(sent, 1);
	expect([...bot.alerts, ...next.alerts]).toEqual([]);
	expect(orderSteam.asked).toHaveLength(1);
}

beforeAll(async () => {
	await mongoose.connection.asPromise();
	await resetTestDatabase();
	await Promise.all(
		[
			KeyPaymentModel,
			KeyPaymentOrderModel,
			KeyTradeOfferModel,
			ProfileModel,
			TradeBotNonceModel,
		].map((m) => m.init())
	);
	await StockModel.create([
		{ priceCents: 169, quantity: 10, type: "key" },
		{ priceCents: 4, quantity: 100, type: "refined" },
	]);
	setDefaultSteamReader(fakeSteamReader(createFakeSteam()));
}, 60_000);

beforeEach(async () => {
	await KeyPaymentOrderModel.deleteMany({});
	// Accepted offers of the tests before: without their orders each one
	// would raise an alert. They stay listed, so that no offer id comes twice.
	for (const id of orderSteam.offers.keys()) {
		orderSteam.set(id, OfferState.Declined);
	}
	orderSteam.asked.length = 0;
	api.state.dies = null;
	api.state.fulfils = 0;
	await api.start();
});

afterEach(() => api.stop());

afterAll(async () => {
	setDefaultSteamReader(null);
	await clearTestDatabase();
	await mongoose.disconnect();
});

describe("the API stops between the player's yes and the credit", () => {
	test("before the bot could say that the offer was accepted", async () => {
		const bot = startBot();
		const sent = await sentOrder(bot);
		await api.stop();
		playerAccepts(sent);
		await bot.look();
		await bot.processor.reconcile().catch(() => undefined);
		expect(await statusOf(sent)).toBe("pending");
		await expectPaid(sent, 0);

		await api.start();
		await bot.look();
		expect(api.state.fulfils).toBe(1);
		await expectPaidForGood(sent, bot);
	});

	test("before the credit, and it is back while the bot still asks", async () => {
		const bot = startBot(api.start);
		const sent = await sentOrder(bot);
		playerAccepts(sent);
		api.state.dies = "before";
		await bot.look();
		expect(api.state.fulfils).toBe(2);
		await expectPaidForGood(sent, bot);
	});

	test("before the credit, and the bot gives up and looks again later", async () => {
		const bot = startBot();
		const sent = await sentOrder(bot);
		playerAccepts(sent);
		api.state.dies = "before";
		await bot.look();
		expect(await statusOf(sent)).toBe("accepted");
		await expectPaid(sent, 0);

		await api.start();
		await bot.processor.reconcile();
		await expectPaidForGood(sent, bot);
	});

	test("before the credit, and the bot restarts as well", async () => {
		const bot = startBot();
		const sent = await sentOrder(bot);
		playerAccepts(sent);
		api.state.dies = "before";
		await bot.look();
		await expectPaid(sent, 0);

		await api.start();
		const next = startBot();
		await Promise.all([next.look(), next.processor.reconcile()]);
		await expectPaidForGood(sent, next);
	});

	test("after the credit, but the bot never got the answer", async () => {
		const bot = startBot(api.start);
		const sent = await sentOrder(bot);
		playerAccepts(sent);
		api.state.dies = "after";
		await bot.look();
		// Asked again, the API says that this trade is already paid.
		expect(api.state.fulfils).toBe(2);
		await expectPaidForGood(sent, bot);
	});

	test("after the credit, and the bot gives up without an answer", async () => {
		const bot = startBot();
		const sent = await sentOrder(bot);
		playerAccepts(sent);
		api.state.dies = "after";
		await bot.look();
		await expectPaid(sent, 1);

		await api.start();
		await bot.processor.reconcile();
		await expectPaidForGood(sent, bot);
	});
});

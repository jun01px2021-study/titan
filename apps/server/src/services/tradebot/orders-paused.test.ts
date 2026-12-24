// Staff pause new trade bot orders (`botOrders` in /admin/flags): a new order
// is refused, and every order made before the pause goes on as usual.
import { afterEach, describe, expect, test } from "bun:test";
import { FeatureFlagModel, KeyPaymentOrderModel } from "@hype/db";

import { clearFlagsCache, isFlagEnabledFresh, setFlag } from "../core/flags";
import {
	claimOrder,
	matchOrder,
	recordDecline,
	releaseOrder,
} from "./bot-orders";
import { fulfilOrder } from "./fulfil";
import { cancelOrder, createOrder, getCurrentOrder } from "./orders";
import { recordTradeVerification } from "./refunds";
import { siteConfig } from "./site-config";
import {
	acceptedOrder,
	assets,
	botFulfil,
	config,
	makeUser,
	nextOfferId,
	ObjectId,
	profileOf,
	registerTradebotSuite,
} from "./tradebot.fixtures";

registerTradebotSuite();

const admin = new ObjectId();
const pause = () => setFlag("botOrders", false, admin);
const resume = () => setFlag("botOrders", true, admin);

const PAUSED = { code: "BOT_ORDERS_PAUSED", status: 503 };

afterEach(async () => {
	await FeatureFlagModel.deleteMany({});
	clearFlagsCache();
});

describe("new orders while staff paused them", () => {
	test("are refused, tell the player to send nothing, and leave no row", async () => {
		await pause();
		const { userId } = await makeUser();
		await expect(
			createOrder(userId, { months: 1 }, config)
		).rejects.toMatchObject(PAUSED);
		await expect(
			createOrder(userId, { amount: 5, give: "refined", want: "gems" }, config)
		).rejects.toThrow("Please don't send any items");
		expect(await KeyPaymentOrderModel.countDocuments({ userId })).toBe(0);
	});

	test("work again after resume, also with the key that was refused", async () => {
		await pause();
		const { userId } = await makeUser();
		const input = { idempotencyKey: crypto.randomUUID(), months: 1 };
		await expect(createOrder(userId, input, config)).rejects.toMatchObject(
			PAUSED
		);
		await resume();
		const { created, order } = await createOrder(userId, input, config);
		expect(created).toBe(true);
		expect(order.status).toBe("pending");
	});

	test("another process sees the pause at once, past the cached flags", async () => {
		const { userId } = await makeUser();
		// This process has read the flag as on; the write comes from elsewhere.
		expect((await siteConfig(config)).ordersPaused).toBe(false);
		await FeatureFlagModel.create({ enabled: false, key: "botOrders" });
		await expect(
			createOrder(userId, { months: 1 }, config)
		).rejects.toMatchObject(PAUSED);
	});

	test("the switch is not the one for withdrawals", async () => {
		await pause();
		expect(await isFlagEnabledFresh("botWithdrawals")).toBe(true);
		await resume();
		await setFlag("botWithdrawals", false, admin);
		const { userId } = await makeUser();
		expect((await createOrder(userId, { months: 1 }, config)).created).toBe(
			true
		);
	});
});

describe("an order from before the pause", () => {
	test("is found, claimed and credited", async () => {
		const user = await makeUser();
		const { order } = await createOrder(user.userId, { months: 1 }, config);
		await pause();

		const tradeOfferId = nextOfferId();
		expect((await matchOrder(user.steamId, order.code)).ok).toBe(true);
		await claimOrder({
			orderId: order.id,
			partner: user.steamId,
			tradeOfferId,
		});
		const paid = await fulfilOrder(
			botFulfil(order.id, tradeOfferId, assets(order.keysRequired)),
			config
		);
		expect(paid.duplicate).toBe(false);
		expect((await profileOf(user.userId))?.plusUntil).toBeInstanceOf(Date);
		expect((await getCurrentOrder(user.userId, config))?.status).toBe(
			"fulfilled"
		);
	});

	test("is held and released", async () => {
		const user = await makeUser();
		const { order } = await createOrder(user.userId, { months: 1 }, config);
		await pause();
		const tradeOfferId = nextOfferId();
		expect(
			await recordDecline({
				orderId: order.id,
				partner: user.steamId,
				reason: "ESCROW",
				state: "held",
				tradeOfferId,
			})
		).toEqual({ recorded: true, state: "held" });
		expect(
			await releaseOrder({
				orderId: order.id,
				reason: "STEAM_FAILED",
				tradeOfferId,
			})
		).toEqual({ released: true, status: "pending" });
	});

	test("is taken back when Steam reverses its trade", async () => {
		const { order, tradeOfferId } = await acceptedOrder();
		await pause();
		await fulfilOrder(
			botFulfil(order.id, tradeOfferId, assets(order.keysRequired)),
			config
		);
		expect(
			await recordTradeVerification({ tradeOfferId, tradeStatus: 7 })
		).toEqual({ reversed: true });
	});

	test("is cancelled by its player", async () => {
		const { userId } = await makeUser();
		const { order } = await createOrder(userId, { months: 1 }, config);
		await pause();
		expect((await cancelOrder(userId, order.id, config)).status).toBe(
			"cancelled"
		);
	});

	test("is still the answer to a repeat of its request", async () => {
		const { userId } = await makeUser();
		const input = { idempotencyKey: crypto.randomUUID(), months: 1 };
		const first = await createOrder(userId, input, config);
		await pause();
		const again = await createOrder(userId, input, config);
		expect(again.created).toBe(false);
		expect(again.order.id).toBe(first.order.id);
	});
});

describe("what the site is told", () => {
	test("orders are paused, and the bot is still there for open orders", async () => {
		expect(await siteConfig(config)).toMatchObject({
			botOnline: true,
			mode: "bot",
			ordersPaused: false,
		});
		await pause();
		expect(await siteConfig(config)).toMatchObject({
			botOnline: true,
			mode: "bot",
			ordersPaused: true,
		});
		// A bot that is switched off is off, not paused by this switch.
		expect(await siteConfig({ ...config, enabled: false })).toMatchObject({
			mode: "paused",
			ordersPaused: false,
		});
	});
});

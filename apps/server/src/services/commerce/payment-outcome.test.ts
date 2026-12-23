// A card payment that delivers nothing: the player and staff hear of it, once
// each. Discord is a fake: nothing leaves the test.
import { describe, expect, test } from "bun:test";
import {
	CheckoutIntentModel,
	DiscordFeedPostModel,
	NotificationModel,
	PaymentOrderModel,
} from "@hype/db";

import {
	failedPaymentMessage,
	failedPaymentText,
	PAYMENT_FAILED_TYPE,
	postFailedPayment,
	postMissedAlerts,
} from "./payment-outcome";
import { handleOrderPaid } from "./polar";
import { makeUser, type Oid, polarOrder, setupTestDb } from "./test-helpers";

setupTestDb("payment-outcome");

const IDS = {
	exchange: "prod_ex",
	expPack: "prod_exp",
	giftcard: "prod_gc",
	titanPlus: "prod_plus",
};
const WEBHOOK = "https://discord.com/api/webhooks/1/test";

/** Discord taking every post. */
function discord() {
	const bodies: string[] = [];
	const fetchImpl = (_url: string, init: RequestInit) => {
		bodies.push(String(init.body));
		return Promise.resolve(Response.json({ id: "42" }));
	};
	return { bodies, deps: { fetchImpl, webhook: WEBHOOK } };
}

const failuresOf = (userId: Oid) =>
	NotificationModel.find({
		recipientId: userId,
		type: PAYMENT_FAILED_TYPE,
	}).lean();

/** A paid order of a product we do not sell, so nothing is delivered. */
const undeliverable = (userId: Oid, fields: Record<string, unknown> = {}) =>
	polarOrder(userId, { productId: "prod_unknown", ...fields });

describe("the player", () => {
	test("gets one notification, however often Polar sends the order", async () => {
		const u = await makeUser();
		const order = undeliverable(u);
		await handleOrderPaid(order, IDS);
		await handleOrderPaid(order, IDS);
		await handleOrderPaid(order, IDS);
		const payment = await PaymentOrderModel.findOne({
			polarOrderId: order.id,
		}).lean();
		expect(payment?.status).toBe("failed");
		const sent = await failuresOf(u);
		expect(sent).toHaveLength(1);
		expect(sent[0]).toMatchObject({
			message: failedPaymentText(order),
			payload: { href: "/billing", paymentOrderId: String(payment?._id) },
			title: "Order Not Delivered",
		});
	});

	test("hears nothing of a payment that was delivered", async () => {
		const u = await makeUser();
		const order = polarOrder(u, {
			billingReason: "subscription_create",
			netAmount: 239,
			productId: "prod_plus",
			subscription: { recurringInterval: "month", recurringIntervalCount: 1 },
		});
		await handleOrderPaid(order, IDS);
		expect(
			(await PaymentOrderModel.findOne({ polarOrderId: order.id }).lean())
				?.status
		).toBe("fulfilled");
		expect(await failuresOf(u)).toHaveLength(0);
	});

	test("is told nothing was charged when nothing was", async () => {
		const u = await makeUser();
		const free = failedPaymentText(undeliverable(u, { netAmount: 0 }));
		expect(free).toContain("nothing was charged");
		expect(failedPaymentText(undeliverable(u))).toContain(
			"Staff have been told"
		);
	});

	test("the checkout learns its payment, never someone else's", async () => {
		const buyer = await makeUser();
		const other = await makeUser();
		await CheckoutIntentModel.create([
			{ polarCheckoutId: "co_mine", slug: "exp-pack", userId: buyer },
			{ polarCheckoutId: "co_other", slug: "exp-pack", userId: other },
		]);
		const mine = undeliverable(buyer, { checkoutId: "co_mine" });
		await handleOrderPaid(mine, IDS);
		await handleOrderPaid(
			undeliverable(buyer, { checkoutId: "co_other" }),
			IDS
		);
		const payment = await PaymentOrderModel.findOne({
			polarOrderId: mine.id,
		}).lean();
		const intentOf = (polarCheckoutId: string) =>
			CheckoutIntentModel.findOne({ polarCheckoutId }).lean();
		expect(String((await intentOf("co_mine"))?.paymentOrderId)).toBe(
			String(payment?._id)
		);
		expect((await intentOf("co_other"))?.paymentOrderId ?? null).toBeNull();
	});
});

describe("staff", () => {
	const payment = {
		amountCents: 500,
		currency: "usd",
		fulfilment: { reason: "unknown product" },
		polarOrderId: "ord_alert",
		productName: "Gift card",
	};

	test("the alert has the order, amount and reason, and nothing of the player", () => {
		const text = JSON.stringify(
			failedPaymentMessage({
				...payment,
				email: "player@example.com",
				userId: "6765a1b2c3d4e5f60000beef",
			} as typeof payment)
		);
		for (const shown of [
			"ord_alert",
			"Gift card",
			"5.00 USD",
			"unknown product",
		]) {
			expect(text).toContain(shown);
		}
		expect(text).not.toContain("player@example.com");
		expect(text).not.toContain("6765a1b2c3d4e5f60000beef");
	});

	test("one post per payment", async () => {
		const { bodies, deps } = discord();
		expect(await postFailedPayment(payment, deps)).toBe("sent");
		expect(await postFailedPayment(payment, deps)).toBe("duplicate");
		expect(bodies).toHaveLength(1);
	});

	test("the hourly run posts what is missing, and only failed payments", async () => {
		await Promise.all([
			DiscordFeedPostModel.deleteMany({}),
			PaymentOrderModel.deleteMany({}),
		]);
		const { bodies, deps } = discord();
		const row = (polarOrderId: string, status: "failed" | "fulfilled") => ({
			...payment,
			polarOrderId,
			polarProductId: "prod_gc",
			slug: "giftcard",
			status,
		});
		await PaymentOrderModel.create([
			row("ord_missed", "failed"),
			row("ord_posted", "failed"),
			row("ord_fine", "fulfilled"),
		]);
		await postFailedPayment({ ...payment, polarOrderId: "ord_posted" }, deps);
		const hourAgo = new Date(Date.now() - 60 * 60_000);
		expect(await postMissedAlerts(hourAgo, deps)).toBe(1);
		expect(await postMissedAlerts(hourAgo, deps)).toBe(0);
		expect(bodies).toHaveLength(2);
		expect(bodies[1]).toContain("ord_missed");
	});
});

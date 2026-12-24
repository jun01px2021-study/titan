// Gems by card (#501): off without a product, credited once per paid order,
// taken back by a refund (a lost chargeback: ./lost-disputes.test.ts). They are
// for spending only. Under 18 is refused for every card checkout in
// lib/age-gate.routes.test.ts.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import {
	CheckoutIntentModel,
	mongoose,
	NotificationModel,
	PaymentOrderModel,
	UserModel,
} from "@hype/db";
import { credit, debit } from "@hype/db/lib/wallet";

import { gemPackOf } from "./card-plan";
import { startCheckout } from "./checkout";
import { handleOrderPaid } from "./polar";
import { handleOrderRefunded } from "./polar-refund";
import {
	ledgerOf,
	makeUser,
	type Oid,
	polarOrder,
	profileOf,
	race,
	setupTestDb,
} from "./test-helpers";

setupTestDb("gem-pack");

const IDS = { gems: "prod_gems" };
const PACK = 5000;

const gemOrder = (userId: Oid, fields: Record<string, unknown> = {}) =>
	polarOrder(userId, {
		product: { metadata: { gems: PACK }, name: "Gems" },
		productId: IDS.gems,
		...fields,
	});

type Order = ReturnType<typeof gemOrder>;

const refunded = (order: Order) => ({
	...order,
	refundedAmount: order.totalAmount,
});

const paymentOf = (order: Order) =>
	PaymentOrderModel.findOne({ polarOrderId: order.id }).lean();

const spend = (userId: Oid, gems: number) =>
	debit(userId, "gems", gems, { reason: "shop.purchase" });

const staffAlerts = () =>
	NotificationModel.countDocuments({ type: "commerce.refund.review" });

beforeAll(async () => {
	await UserModel.create({
		email: "staff@test.invalid",
		name: "staff",
		role: "admin",
	});
});

beforeEach(async () => {
	await Promise.all([
		NotificationModel.deleteMany({}),
		PaymentOrderModel.deleteMany({}),
	]);
});

describe("checkout", () => {
	const create = () =>
		Promise.resolve({
			id: `co_${new mongoose.Types.ObjectId().toHexString()}`,
			url: "https://polar.test/gems",
		});

	test("the switch is off while no gem product is set", async () => {
		const userId = String(await makeUser());
		await expect(
			startCheckout({ slug: "gem-pack", userId }, {}, create)
		).rejects.toMatchObject({ code: "NOT_CONFIGURED", status: 503 });
		expect(await CheckoutIntentModel.countDocuments({ userId })).toBe(0);
	});

	test("with a product the server picks it and records the buyer", async () => {
		const userId = String(await makeUser());
		await startCheckout({ slug: "gem-pack", userId }, IDS, (params) => {
			expect(params).toMatchObject({
				allowDiscountCodes: false,
				externalCustomerId: userId,
				products: [IDS.gems],
			});
			return create();
		});
		expect(
			await CheckoutIntentModel.countDocuments({ slug: "gem-pack", userId })
		).toBe(1);
	});
});

describe("a paid gem pack", () => {
	test("credits the gems once, however often the webhook comes", async () => {
		const buyer = await makeUser({ gems: 100 });
		const order = gemOrder(buyer);
		await race(5, () => handleOrderPaid(order, IDS));
		await handleOrderPaid(order, IDS);
		expect(await profileOf(buyer)).toMatchObject({
			gems: 100 + PACK,
			gemsWithdrawable: 100, // the bought ones are for spending only
		});
		expect(await ledgerOf(buyer, "exchange.card-gems")).toHaveLength(1);
		expect(await paymentOf(order)).toMatchObject({
			fulfilment: { gems: PACK },
			slug: "gem-pack",
			status: "fulfilled",
		});
	});

	test("nothing for a $0 or discounted order", async () => {
		const buyer = await makeUser();
		const free = gemOrder(buyer, { netAmount: 0 });
		const cheaper = gemOrder(buyer, { discountAmount: 100 });
		await handleOrderPaid(free, IDS);
		await handleOrderPaid(cheaper, IDS);
		expect((await profileOf(buyer))?.gems).toBe(0);
		expect((await paymentOf(free))?.status).toBe("failed");
		expect((await paymentOf(cheaper))?.status).toBe("failed");
	});

	test("a product without a gem count fails, so Polar sends it again", async () => {
		const buyer = await makeUser();
		const order = gemOrder(buyer, {
			product: { metadata: {}, name: "Gems" },
		});
		await expect(handleOrderPaid(order, IDS)).rejects.toThrow("metadata.gems");
		expect(await paymentOf(order)).toBeNull();
		await handleOrderPaid({ ...order, product: gemOrder(buyer).product }, IDS);
		expect((await profileOf(buyer))?.gems).toBe(PACK);
	});
});

describe("a refund", () => {
	test("takes unspent gems back once", async () => {
		const buyer = await makeUser({ gems: 100 });
		const order = gemOrder(buyer);
		await handleOrderPaid(order, IDS);
		await handleOrderRefunded(refunded(order));
		await handleOrderRefunded(refunded(order));
		expect(await profileOf(buyer)).toMatchObject({
			gems: 100,
			gemsWithdrawable: 100,
		});
		expect(await ledgerOf(buyer, "exchange.card-refunded")).toHaveLength(1);
		expect((await paymentOf(order))?.status).toBe("refunded");
		expect(await staffAlerts()).toBe(0);
	});

	test("leaves the player's other gems withdrawable when the pack was partly spent", async () => {
		const buyer = await makeUser({ gems: 100 });
		const order = gemOrder(buyer);
		await handleOrderPaid(order, IDS);
		await spend(buyer, 100);
		expect((await profileOf(buyer))?.gemsWithdrawable).toBe(100);
		await credit(buyer, "gems", 100, { reason: "trade.receive" });
		await handleOrderRefunded(refunded(order));
		expect(await profileOf(buyer)).toMatchObject({
			gems: 100,
			gemsWithdrawable: 100,
		});
	});

	test("of spent gems stops at zero, records the rest and tells staff", async () => {
		const buyer = await makeUser();
		const order = gemOrder(buyer);
		await handleOrderPaid(order, IDS);
		await spend(buyer, 4000);
		await handleOrderRefunded(refunded(order));
		await handleOrderRefunded(refunded(order));
		expect((await profileOf(buyer))?.gems).toBe(0);
		const [owed, ...more] = await ledgerOf(
			buyer,
			"exchange.card-refunded-owed"
		);
		expect(more).toHaveLength(0);
		expect(owed).toMatchObject({
			balanceAfter: 0,
			delta: 0,
			meta: { owed: 4000 },
		});
		expect((await paymentOf(order))?.unrecovered).toMatchObject({
			owed: 4000,
			taken: 1000,
			type: "gems.spent",
		});
		expect(await staffAlerts()).toBe(1);
	});

	test("before the payment arrived: the late payment gives nothing", async () => {
		const buyer = await makeUser();
		const order = gemOrder(buyer);
		await handleOrderRefunded(refunded(order));
		await handleOrderPaid(order, IDS);
		expect((await profileOf(buyer))?.gems).toBe(0);
	});
});

describe("gemPackOf", () => {
	type Product = Parameters<typeof gemPackOf>[0];
	const product = (fields: Record<string, unknown> = {}) =>
		({
			is_archived: false,
			metadata: { gems: PACK },
			prices: [
				{
					amount_type: "fixed",
					is_archived: false,
					price_amount: 499,
					price_currency: "usd",
				},
			],
			recurring_interval: null,
			...fields,
		}) as unknown as Product;

	test("reads the gems and the price the checkout asks", () => {
		expect(gemPackOf(product())).toEqual({
			amountCents: 499,
			currency: "USD",
			gems: PACK,
		});
	});

	test("nothing to sell without a whole gem count, a price, or when archived or monthly", () => {
		expect(gemPackOf(product({ metadata: {} }))).toBeNull();
		expect(gemPackOf(product({ metadata: { gems: 1.5 } }))).toBeNull();
		expect(gemPackOf(product({ prices: [] }))).toBeNull();
		expect(gemPackOf(product({ is_archived: true }))).toBeNull();
		expect(gemPackOf(product({ recurring_interval: "month" }))).toBeNull();
	});
});

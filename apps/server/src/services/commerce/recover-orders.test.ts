// Paid Polar orders whose webhook never came. Polar is a fake list: nothing
// here reaches it.
import { beforeEach, describe, expect, test } from "bun:test";
import {
	CheckoutIntentModel,
	DonationModel,
	mongoose,
	PaymentOrderModel,
} from "@hype/db";

import { checkoutStatus } from "./checkout-status";
import { createPolarFulfilment } from "./polar";
import {
	type PolarOrderRow,
	type PolarOrdersApi,
	RECOVER_WINDOW_MS,
	recoverPaidOrders,
	WEBHOOK_HEAD_START_MS,
} from "./recover-orders";
import { makeUser, type Oid, setupTestDb } from "./test-helpers";

setupTestDb("recover-orders");

const IDS = {
	exchange: "prod_ex",
	expPack: "prod_exp",
	giftcard: "prod_gc",
	titanPlus: "prod_plus",
};
const fulfil = createPolarFulfilment(IDS).orderPaid;
const newId = (prefix: string) =>
	`${prefix}_${new mongoose.Types.ObjectId().toHexString()}`;

/** Polar's list of paid orders; keeps what it was asked. */
function fakeOrders(rows: PolarOrderRow[]) {
	const queries: Parameters<PolarOrdersApi["iterList"]>[0][] = [];
	const api: PolarOrdersApi = {
		async *iterList(query) {
			queries.push(query);
			yield* rows;
		},
	};
	return { api, queries };
}

/** A paid Titan+ month as Polar's API lists it. */
const paidOrder = (
	userId: Oid,
	checkoutId: string | null,
	fields: Record<string, unknown> = {}
): PolarOrderRow =>
	({
		billing_reason: "subscription_create",
		checkout_id: checkoutId,
		currency: "usd",
		customer: { external_id: String(userId) },
		customer_id: "cus_test",
		description: "Titan+",
		discount_amount: 0,
		discount_id: null,
		id: newId("ord"),
		metadata: {},
		net_amount: 239,
		product: { metadata: {}, name: "Titan+" },
		product_id: "prod_plus",
		refunded_amount: 0,
		refunded_tax_amount: 0,
		status: "paid",
		subscription: {
			checkout_id: checkoutId,
			recurring_interval: "month",
			recurring_interval_count: 1,
		},
		subscription_id: newId("sub"),
		total_amount: 239,
		...fields,
	}) as unknown as PolarOrderRow;

async function checkoutOf(userId: Oid): Promise<string> {
	const polarCheckoutId = newId("co");
	await CheckoutIntentModel.create({
		polarCheckoutId,
		slug: "titan-plus",
		userId,
	});
	return polarCheckoutId;
}

const donationsOf = (userId: Oid) => DonationModel.countDocuments({ userId });

beforeEach(async () => {
	await CheckoutIntentModel.deleteMany({});
});

describe("recoverPaidOrders", () => {
	test("delivers a missed order once, and asks for recent paid ones only", async () => {
		const u = await makeUser();
		const checkoutId = await checkoutOf(u);
		const order = paidOrder(u, checkoutId);
		const { api, queries } = fakeOrders([order]);
		const now = new Date();
		const first = await recoverPaidOrders({ api, fulfil, now });
		expect(first).toMatchObject({ checked: 1, recovered: [order.id] });
		expect(queries[0]).toMatchObject({
			created_after: new Date(now.getTime() - RECOVER_WINDOW_MS).toISOString(),
			created_before: new Date(
				now.getTime() - WEBHOOK_HEAD_START_MS
			).toISOString(),
			status: "paid",
		});
		expect((await checkoutStatus(String(u), checkoutId)).state).toBe(
			"delivered"
		);
		const second = await recoverPaidOrders({ api, fulfil, now });
		expect(second).toMatchObject({ checked: 1, recovered: [], unsettled: [] });
		expect(await donationsOf(u)).toBe(1);
		expect(
			await PaymentOrderModel.countDocuments({ polarOrderId: order.id })
		).toBe(1);
	});

	test("leaves orders that are not of our checkouts alone", async () => {
		const u = await makeUser();
		const other = await makeUser();
		const checkoutId = await checkoutOf(u);
		const rows = [
			paidOrder(u, null), // no checkout
			paidOrder(u, "co_elsewhere"), // a checkout we did not make
			paidOrder(other, checkoutId), // another customer than its buyer
			paidOrder(u, checkoutId, { status: "refunded" }),
		];
		const result = await recoverPaidOrders({
			api: fakeOrders(rows).api,
			fulfil,
		});
		expect(result).toMatchObject({
			recovered: [],
			undelivered: [],
			unsettled: [],
		});
		expect(
			await PaymentOrderModel.countDocuments({
				polarOrderId: { $in: rows.map((row) => row.id) },
			})
		).toBe(0);
		expect((await donationsOf(u)) + (await donationsOf(other))).toBe(0);
	});

	test("a renewal counts by the checkout of its subscription", async () => {
		const u = await makeUser();
		const checkoutId = await checkoutOf(u);
		const renewal = paidOrder(u, null, {
			billing_reason: "subscription_cycle",
			subscription: {
				checkout_id: checkoutId,
				recurring_interval: "month",
				recurring_interval_count: 1,
			},
		});
		const { recovered } = await recoverPaidOrders({
			api: fakeOrders([renewal]).api,
			fulfil,
		});
		expect(recovered).toEqual([renewal.id]);
	});

	test("one order that cannot be handled does not stop the next", async () => {
		const [a, b] = [await makeUser(), await makeUser()];
		const bad = paidOrder(a, await checkoutOf(a));
		const good = paidOrder(b, await checkoutOf(b));
		const result = await recoverPaidOrders({
			api: fakeOrders([bad, good]).api,
			fulfil: (order) =>
				order.id === bad.id
					? Promise.reject(new Error("database is busy"))
					: fulfil(order),
		});
		expect(result.recovered).toEqual([good.id]);
		expect(result.unsettled).toEqual([
			{ error: "database is busy", id: bad.id },
		]);
	});

	test("an order that delivers nothing is listed as undelivered", async () => {
		const u = await makeUser();
		const order = paidOrder(u, await checkoutOf(u), {
			product_id: "prod_unknown",
		});
		const result = await recoverPaidOrders({
			api: fakeOrders([order]).api,
			fulfil,
		});
		expect(result).toMatchObject({ recovered: [], undelivered: [order.id] });
	});

	test("without a checkout of ours, Polar is not asked", async () => {
		const { api, queries } = fakeOrders([]);
		expect((await recoverPaidOrders({ api, fulfil })).checked).toBe(0);
		expect(queries).toHaveLength(0);
	});
});

// The cart as an in-game menu (#1953): what `GET /players/:steamId64/cart`
// shows, `store.cart.set`, `store.cart.clear` and paying with
// `store.cart.checkout`: once per event id, never more than the total the
// player saw, never what is no longer on sale.
//
// Run: TEST_DATABASE_URL=mongodb://127.0.0.1:27017/hype_test_game_cart?replicaSet=rs0 bun test src/services/game/store/cart.test.ts
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";

import {
	CartItemModel,
	GameServerModel,
	LedgerEntryModel,
	ShopPurchaseModel,
	StoreItemModel,
	VoucherUseModel,
} from "@hype/db";
import type { GameCart } from "@hype/game-contract";

import type { App } from "../../../app";
import { addToCart } from "../../commerce/cart";
import { setCartVoucher } from "../../commerce/vouchers";
import { createVoucher } from "../../commerce/vouchers-admin";
import { setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";
import {
	A,
	B,
	CONSUMABLE,
	join,
	only,
	owned,
	profileOf,
	resetStore,
	SHOP_ITEM,
	STORE_MODELS,
	seedCatalog,
} from "./test-kit";

let app: App;

setDefaultTimeout(30_000);

beforeAll(async () => {
	app = await setupGameTests([
		...STORE_MODELS,
		"CartVoucher",
		"Voucher",
		"VoucherUse",
	]);
}, 120_000);

beforeEach(resetStore);

/** A on a server with 2 Fancy Trails (800 each) and 1 Nuke (500) in the cart. */
async function shopper(credits: number) {
	const ids = await seedCatalog();
	const sim = await createSimServer(app);
	const userId = await join(sim, A, credits);
	if (!userId) {
		throw new Error("the player has no profile");
	}
	await addToCart(userId, String(SHOP_ITEM), 2);
	await addToCart(userId, String(CONSUMABLE));
	return { ids, sim, userId };
}

async function readCart(sim: SimServer): Promise<GameCart> {
	const res = await sim.request("GET", `/players/${A}/cart`);
	expect(res.status).toBe(200);
	return (await res.json()) as GameCart;
}

const checkout = (sim: SimServer, expectedTotalCents: number) =>
	sim.emit(
		"store.cart.checkout",
		A,
		{ expectedTotalCents: String(expectedTotalCents) },
		{ immediate: true }
	);

async function pay(sim: SimServer, expectedTotalCents: number) {
	const row = checkout(sim, expectedTotalCents);
	const { results } = await sim.flush();
	return only(results, sim, row.seq);
}

/** Nothing was bought: the balance, the cart and the log are as before. */
async function expectNothingPaid(credits: number, units = 3) {
	expect((await profileOf(A))?.credits).toBe(credits);
	expect(await CartItemModel.countDocuments()).toBe(units);
	expect(await ShopPurchaseModel.countDocuments()).toBe(0);
}

const endSale = (legacyId: number) =>
	StoreItemModel.updateOne({ legacyId }, { saleEndsAt: Date.now() - 1000 });

describe("reading the cart", () => {
	test("items, amounts, prices, total and the balance after", async () => {
		const { sim } = await shopper(5000);
		expect(await readCart(sim)).toEqual({
			balanceCents: "5000",
			count: 3,
			ended: [],
			leftCents: "2900",
			lines: [
				{
					n: 2,
					name: "Fancy Trail",
					quality: "Common",
					ref: String(SHOP_ITEM),
					totalCents: "1600",
					unitCents: "800",
				},
				{
					n: 1,
					name: "Nuke",
					quality: "Epic",
					ref: String(CONSUMABLE),
					totalCents: "500",
					unitCents: "500",
				},
			],
			missingCents: "0",
			totalCents: "2100",
			voucher: null,
		});
	});

	test("says how much is missing", async () => {
		const { sim } = await shopper(2000);
		expect(await readCart(sim)).toMatchObject({
			balanceCents: "2000",
			leftCents: "0",
			missingCents: "100",
		});
	});

	test("lists an item whose sale ended apart, outside the total", async () => {
		const { sim } = await shopper(5000);
		await endSale(CONSUMABLE);
		expect(await readCart(sim)).toMatchObject({
			count: 2,
			ended: [{ n: 1, name: "Nuke", ref: String(CONSUMABLE) }],
			totalCents: "1600",
		});
	});

	test("only for a player on this server", async () => {
		const { sim } = await shopper(5000);
		expect((await sim.request("GET", `/players/${B}/cart`)).status).toBe(403);
	});
});

describe("changing the cart", () => {
	test("sets an amount, takes an item out, refuses what is not in it", async () => {
		const { sim } = await shopper(5000);
		const more = sim.emit("store.cart.set", A, {
			itemRef: String(SHOP_ITEM),
			quantity: 5,
		});
		const out = sim.emit("store.cart.set", A, {
			itemRef: String(CONSUMABLE),
			quantity: 0,
		});
		const again = sim.emit("store.cart.set", A, {
			itemRef: String(CONSUMABLE),
			quantity: 1,
		});
		const full = sim.emit("store.cart.set", A, {
			itemRef: String(SHOP_ITEM),
			quantity: 101,
		});
		const { results } = await sim.flush();
		expect(only(results, sim, more.seq)).toMatchObject({
			result: { cartCount: 6, quantity: 5 },
			status: "applied",
		});
		expect(only(results, sim, out.seq)).toMatchObject({
			result: { cartCount: 5, quantity: 0 },
			status: "applied",
		});
		expect(only(results, sim, again.seq).code).toBe("NOT_IN_CART");
		expect(only(results, sim, full.seq).code).toBe("INVALID_PAYLOAD");
		expect(await CartItemModel.countDocuments()).toBe(5);
	});

	test("empties the cart, ended sales too; an empty cart is no error", async () => {
		const { sim } = await shopper(5000);
		await endSale(CONSUMABLE);
		const first = sim.emit("store.cart.clear", A, {});
		const second = sim.emit("store.cart.clear", A, {});
		const { results } = await sim.flush();
		expect(only(results, sim, first.seq).result).toEqual({ removed: 3 });
		expect(only(results, sim, second.seq).result).toEqual({ removed: 0 });
		expect(await readCart(sim)).toMatchObject({ count: 0, totalCents: "0" });
	});
});

describe("paying", () => {
	test("a payment sent twice is charged once", async () => {
		const { ids, sim } = await shopper(5000);
		const row = checkout(sim, 2100);
		const { responses, results } = await sim.flush({ duplicate: true });
		expect(responses.map((r) => r.body?.results[0]?.status)).toEqual([
			"applied",
			"duplicate",
		]);
		expect(only(results, sim, row.seq).result).toEqual({
			balanceCents: "2900",
			count: 3,
			items: [
				{ n: 2, name: "Fancy Trail", quality: "Common" },
				{ n: 1, name: "Nuke", quality: "Epic" },
			],
			totalCents: "2100",
		});
		expect((await profileOf(A))?.credits).toBe(2900);
		expect(await owned(A, ids.get(SHOP_ITEM))).toBe(2);
		expect(await owned(A, ids.get(CONSUMABLE))).toBe(1);
		expect(await CartItemModel.countDocuments()).toBe(0);
		expect(await ShopPurchaseModel.countDocuments()).toBe(1);
		expect(await LedgerEntryModel.countDocuments({ reason: "shop.cart" })).toBe(
			1
		);
		expect(responses[0]?.body?.hot?.[A]?.["wallet.credits"]).toBe("2900");
	});

	test("a lost answer and three retries at once charge once", async () => {
		const { ids, sim } = await shopper(5000);
		const row = checkout(sim, 2100);
		await sim.flush({ dropResponse: true });
		const { responses } = await sim.flush({ concurrent: 3 });
		const statuses = responses.map(
			(r) => r.body?.results.find((x) => x.id === sim.eventId(row.seq))?.status
		);
		expect(statuses.every((s) => s === "duplicate")).toBe(true);
		expect((await profileOf(A))?.credits).toBe(2900);
		expect(await owned(A, ids.get(SHOP_ITEM))).toBe(2);
		expect(await ShopPurchaseModel.countDocuments()).toBe(1);
	});

	test("two payments in a row: the second finds an empty cart", async () => {
		const { sim } = await shopper(5000);
		expect((await pay(sim, 2100)).status).toBe("applied");
		expect(await pay(sim, 2100)).toMatchObject({
			code: "CART_EMPTY",
			status: "rejected",
		});
		expect((await profileOf(A))?.credits).toBe(2900);
	});

	test("a higher price is refused, the new total is paid after a second yes", async () => {
		const { sim } = await shopper(5000);
		await StoreItemModel.updateOne({ legacyId: CONSUMABLE }, { price: 600 });
		expect(await pay(sim, 2100)).toMatchObject({
			code: "PRICE_CHANGED",
			status: "rejected",
		});
		await expectNothingPaid(5000);
		expect((await readCart(sim)).totalCents).toBe("2200");
		expect((await pay(sim, 2200)).status).toBe("applied");
		expect((await profileOf(A))?.credits).toBe(2800);
	});

	test("a short balance pays nothing", async () => {
		const { sim } = await shopper(2099);
		expect(await pay(sim, 2100)).toMatchObject({
			code: "INSUFFICIENT_FUNDS",
			status: "rejected",
		});
		await expectNothingPaid(2099);
	});

	test("an item no longer on sale stops the payment, then stays behind", async () => {
		const { ids, sim } = await shopper(5000);
		await endSale(CONSUMABLE);
		expect(await pay(sim, 2100)).toMatchObject({
			code: "SALE_ENDED",
			status: "rejected",
		});
		await expectNothingPaid(5000);
		// The menu shows the new total; the ended item is not part of it.
		expect((await pay(sim, 1600)).status).toBe("applied");
		expect((await profileOf(A))?.credits).toBe(3400);
		expect(await owned(A, ids.get(CONSUMABLE))).toBe(0);
		expect(await CartItemModel.countDocuments()).toBe(1);
	});

	test("over the server's spending limit nothing is bought", async () => {
		const { sim } = await shopper(5000);
		await GameServerModel.updateOne(
			{ _id: sim.serverId },
			{ $set: { "budgets.storeSpentCents": 2000 } }
		);
		expect(await pay(sim, 2100)).toMatchObject({
			code: "BUDGET_EXCEEDED",
			status: "rejected",
		});
		await expectNothingPaid(5000);
	});

	test("the cart's voucher is taken off and used up once", async () => {
		const { sim, userId } = await shopper(5000);
		await createVoucher(
			{
				code: "TENOFF",
				itemIds: [],
				kind: "percent",
				name: "Ten off",
				uses: 0,
				validSeconds: 604_800,
				value: 10,
			},
			{ id: "a".repeat(24), name: "Staff" }
		);
		await setCartVoucher(userId, { code: "TENOFF" });
		expect(await readCart(sim)).toMatchObject({
			totalCents: "1890",
			voucher: { discountCents: "210", name: "Ten off", problem: "" },
		});
		checkout(sim, 1890);
		await sim.flush({ duplicate: true });
		expect((await profileOf(A))?.credits).toBe(5000 - 1890);
		expect(await VoucherUseModel.countDocuments()).toBe(1);
	});
});

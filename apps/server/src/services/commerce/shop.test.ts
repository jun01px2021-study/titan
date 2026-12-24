// Shop, cart and gift-shop spend paths: happy path (balance delta + ledger
// ref), insufficient funds, idempotent replay and concurrency for each.
import { describe, expect, test } from "bun:test";

import {
	CartItemModel,
	InventoryItemModel,
	NotificationModel,
	ShopPurchaseModel,
	StoreItemModel,
} from "@hype/db";
import { clearCache } from "../stats/cache";
import {
	addToCart,
	checkoutCart,
	decrementCart,
	getCart,
	removeFromCart,
	setCartQuantity,
} from "./cart";
import { CATALOG_CACHE_PREFIX, listCatalog } from "./catalog";
import { buyExpPack, buyGiftCard, buyItem, buyPlusGift } from "./shop";
import {
	ledgerOf,
	makeItem,
	makeUser,
	profileOf,
	race,
	setupTestDb,
} from "./test-helpers";

setupTestDb("shop");

const key = () => crypto.randomUUID();

describe("buy now", () => {
	test("charges the sale price, grants the item and refs the purchase in the ledger", async () => {
		const userId = await makeUser({ credits: 5000 });
		const itemId = await makeItem({ price: 1000, sale: 0.25 });
		const res = await buyItem(userId, itemId, key());
		expect(res.total).toBe(750);
		expect(res.replayed).toBe(false);
		expect((await profileOf(userId))?.credits).toBe(4250);
		expect(await InventoryItemModel.countDocuments({ userId })).toBe(1);
		const [entry] = await ledgerOf(userId, "shop.purchase");
		expect(entry?.delta).toBe(-750);
		expect(entry?.refType).toBe("ShopPurchase");
		expect(entry?.refId).toBe(res.purchaseId);
	});

	test("insufficient funds leaves the balance unchanged and grants nothing", async () => {
		const userId = await makeUser({ credits: 499 });
		const itemId = await makeItem({ price: 500 });
		await expect(buyItem(userId, itemId, key())).rejects.toMatchObject({
			code: "INSUFFICIENT_FUNDS",
		});
		expect((await profileOf(userId))?.credits).toBe(499);
		expect(await InventoryItemModel.countDocuments({ userId })).toBe(0);
		expect(await ShopPurchaseModel.countDocuments({ userId })).toBe(0);
	});

	test("concurrent buys with balance for one → exactly one succeeds", async () => {
		const userId = await makeUser({ credits: 500 });
		const itemId = await makeItem({ price: 500 });
		const { ok } = await race(10, () => buyItem(userId, itemId, key()));
		expect(ok).toHaveLength(1);
		expect((await profileOf(userId))?.credits).toBe(0);
		expect(await InventoryItemModel.countDocuments({ userId })).toBe(1);
		expect((await StoreItemModel.findById(itemId).lean())?.sold).toBe(1);
	});

	test("many buyers of one item at once all succeed (no shared write in the money transaction)", async () => {
		const itemId = await makeItem({ price: 100 });
		const buyers = await Promise.all(
			Array.from({ length: 40 }, () => makeUser({ credits: 1000 }))
		);
		const results = await Promise.allSettled(
			buyers.map((userId) => buyItem(userId, itemId, key()))
		);
		const failed = results.filter((r) => r.status === "rejected");
		expect(failed).toEqual([]);
		expect((await StoreItemModel.findById(itemId).lean())?.sold).toBe(40);
		expect(await ShopPurchaseModel.countDocuments({})).toBeGreaterThanOrEqual(
			40
		);
	}, 60_000);

	test("same key concurrently → charged once, one replay", async () => {
		const userId = await makeUser({ credits: 5000 });
		const itemId = await makeItem({ price: 1000 });
		const k = key();
		const { ok } = await race(2, () => buyItem(userId, itemId, k));
		expect(ok.map((r) => r.replayed).sort()).toEqual([false, true]);
		expect((await profileOf(userId))?.credits).toBe(4000);
	});

	test("a retry after the item stopped being sold replays the stored purchase", async () => {
		const userId = await makeUser({ credits: 500 });
		const itemId = await makeItem({ price: 500 });
		const k = key();
		const first = await buyItem(userId, itemId, k);
		// Out of money and the item is gone from the shop: checks must not re-run.
		await StoreItemModel.updateOne({ _id: itemId }, { price: 0 });
		const again = await buyItem(userId, itemId, k);
		expect(again.replayed).toBe(true);
		expect(again.purchaseId).toBe(first.purchaseId);
		expect((await profileOf(userId))?.credits).toBe(0);
	});

	test("a key reused for a different item is rejected, not replayed", async () => {
		const userId = await makeUser({ credits: 5000 });
		const a = await makeItem({ price: 100 });
		const b = await makeItem({ price: 200 });
		const k = key();
		await buyItem(userId, a, k);
		await expect(buyItem(userId, b, k)).rejects.toMatchObject({
			code: "IDEMPOTENCY_KEY_REUSED",
			status: 422,
		});
		expect((await profileOf(userId))?.credits).toBe(4900);
	});

	test("200 copies in one purchase: one charge, 200 in the inventory (#1823)", async () => {
		const userId = await makeUser({ credits: 25_000 });
		const itemId = await makeItem({ price: 100 });
		const k = key();
		const res = await buyItem(userId, itemId, k, 100, 200);
		expect(res.total).toBe(20_000);
		expect(res.items).toHaveLength(200);
		// Pressed twice: the same purchase again, not a second one.
		expect((await buyItem(userId, itemId, k, 100, 200)).replayed).toBe(true);
		expect((await profileOf(userId))?.credits).toBe(5000);
		expect(await InventoryItemModel.countDocuments({ userId })).toBe(200);
		expect(await ShopPurchaseModel.countDocuments({ userId })).toBe(1);
		const entries = await ledgerOf(userId, "shop.purchase");
		expect(entries.map((entry) => entry.delta)).toEqual([-20_000]);
		// The key belongs to that amount.
		await expect(buyItem(userId, itemId, k, 100, 3)).rejects.toMatchObject({
			code: "IDEMPOTENCY_KEY_REUSED",
		});
	}, 60_000);

	test("credits for 2 of 3 copies buy none", async () => {
		const userId = await makeUser({ credits: 299 });
		const itemId = await makeItem({ price: 100 });
		await expect(buyItem(userId, itemId, key(), 100, 3)).rejects.toMatchObject({
			code: "INSUFFICIENT_FUNDS",
		});
		expect((await profileOf(userId))?.credits).toBe(299);
		expect(await InventoryItemModel.countDocuments({ userId })).toBe(0);
	});

	test("gift / exp-pack items cannot be bought from the shop", async () => {
		const userId = await makeUser({ credits: 5000 });
		const giftId = await makeItem({ function: "Item_Gift5" });
		await expect(buyItem(userId, giftId, key())).rejects.toMatchObject({
			code: "NOT_PURCHASABLE",
		});
		expect((await profileOf(userId))?.credits).toBe(5000);
	});
});

describe("cart", () => {
	test("add / decrement / remove keep the cart consistent", async () => {
		const userId = await makeUser();
		const a = await makeItem({ price: 300 });
		await addToCart(userId, a);
		await addToCart(userId, a);
		await addToCart(userId, a);
		expect((await decrementCart(userId, a)).quantity).toBe(2);
		expect((await getCart(userId)).total).toBe(600);
		await removeFromCart(userId, a);
		expect(await CartItemModel.countDocuments({ userId })).toBe(0);
		await expect(decrementCart(userId, a)).rejects.toMatchObject({
			code: "NOT_IN_CART",
		});
		await expect(removeFromCart(userId, a)).rejects.toMatchObject({
			code: "NOT_IN_CART",
		});
	});

	test("a set quantity is exact, up, down and to nothing (#1823)", async () => {
		const userId = await makeUser();
		const a = await makeItem({ price: 300 });
		const b = await makeItem({ price: 100 });
		await expect(setCartQuantity(userId, a, 5)).rejects.toMatchObject({
			code: "NOT_IN_CART",
		});
		await addToCart(userId, a);
		await addToCart(userId, b, 10);
		const lines = async () =>
			(await getCart(userId)).lines.map((line) => line.quantity);
		await setCartQuantity(userId, a, 90);
		expect(await lines()).toEqual([90, 10]);
		await expect(setCartQuantity(userId, a, 91)).rejects.toMatchObject({
			code: "CART_FULL",
		});
		await expect(addToCart(userId, a)).rejects.toMatchObject({
			code: "CART_FULL",
		});
		await setCartQuantity(userId, a, 2);
		expect(await lines()).toEqual([2, 10]);
		await setCartQuantity(userId, a, 0);
		expect(await lines()).toEqual([10]);
	});

	test("the same quantity set twice at once is set once", async () => {
		const userId = await makeUser();
		const a = await makeItem({ price: 300 });
		await addToCart(userId, a);
		const { ok } = await race(4, () => setCartQuantity(userId, a, 7));
		expect(ok).toHaveLength(4);
		expect(await CartItemModel.countDocuments({ userId })).toBe(7);
	});

	test("concurrent decrements of one unit remove it once", async () => {
		const userId = await makeUser();
		const a = await makeItem({ price: 300 });
		await addToCart(userId, a);
		const { ok } = await race(5, () => decrementCart(userId, a));
		expect(ok).toHaveLength(1);
		expect(await CartItemModel.countDocuments({ userId })).toBe(0);
	});

	test("checkout as a gift moves every unit to the recipient", async () => {
		const buyer = await makeUser({ credits: 3000 });
		const friend = await makeUser();
		const a = await makeItem({ price: 1000, sale: 0.5 });
		const b = await makeItem({ price: 1000 });
		await addToCart(buyer, a);
		await addToCart(buyer, a);
		await addToCart(buyer, b);
		const res = await checkoutCart(buyer, key(), String(friend));
		expect(res.total).toBe(2000);
		expect(res.recipient?.id).toBe(String(friend));
		expect((await profileOf(buyer))?.credits).toBe(1000);
		expect(await InventoryItemModel.countDocuments({ userId: friend })).toBe(3);
		expect(await CartItemModel.countDocuments({ userId: buyer })).toBe(0);
		expect(
			await NotificationModel.countDocuments({
				recipientId: friend,
				type: "shop.gift.cart",
			})
		).toBe(1);
		const [entry] = await ledgerOf(buyer, "shop.cart.gift");
		expect(entry?.refId).toBe(res.purchaseId);
	});

	test("insufficient funds keeps the cart and the balance", async () => {
		const buyer = await makeUser({ credits: 100 });
		await addToCart(buyer, await makeItem({ price: 1000 }));
		await expect(checkoutCart(buyer, key())).rejects.toMatchObject({
			code: "INSUFFICIENT_FUNDS",
		});
		expect(await CartItemModel.countDocuments({ userId: buyer })).toBe(1);
		expect((await profileOf(buyer))?.credits).toBe(100);
	});

	test("retry of a committed checkout replays it instead of CART_EMPTY", async () => {
		const buyer = await makeUser({ credits: 5000 });
		const friend = await makeUser();
		await addToCart(buyer, await makeItem({ price: 1000 }));
		const k = key();
		const first = await checkoutCart(buyer, k, String(friend));
		const again = await checkoutCart(buyer, k, String(friend));
		expect(again.replayed).toBe(true);
		expect(again.purchaseId).toBe(first.purchaseId);
		// The replay reports the stored recipient.
		expect(again.recipient?.id).toBe(String(friend));
		expect((await profileOf(buyer))?.credits).toBe(4000);
	});

	test("concurrent checkouts of one cart charge once", async () => {
		const buyer = await makeUser({ credits: 10_000 });
		await addToCart(buyer, await makeItem({ price: 1000 }));
		const { ok } = await race(5, () => checkoutCart(buyer, key()));
		expect(ok).toHaveLength(1);
		expect((await profileOf(buyer))?.credits).toBe(9000);
		expect(await InventoryItemModel.countDocuments({ userId: buyer })).toBe(1);
	});
});

describe("gift shop", () => {
	test("gift card: credits debited, item delivered to the recipient, notified", async () => {
		const buyer = await makeUser({ credits: 2000 });
		const friend = await makeUser();
		const card = await makeItem({ function: "Item_Gift10", price: 1000 });
		const res = await buyGiftCard(buyer, card, String(friend), key());
		expect(res.currency).toBe("credits");
		expect((await profileOf(buyer))?.credits).toBe(1000);
		expect(await InventoryItemModel.countDocuments({ userId: friend })).toBe(1);
		expect(
			await NotificationModel.countDocuments({
				recipientId: friend,
				type: "shop.gift.giftcard",
			})
		).toBe(1);
	});

	test("plus gift: gems debited; insufficient gems grants nothing", async () => {
		const buyer = await makeUser({ gems: 1500 });
		const friend = await makeUser();
		const pass = await makeItem({ function: "Item_Plus1", price: 1000 });
		await buyPlusGift(buyer, pass, String(friend), key());
		expect((await profileOf(buyer))?.gems).toBe(500);
		await expect(
			buyPlusGift(buyer, pass, String(friend), key())
		).rejects.toMatchObject({ code: "INSUFFICIENT_FUNDS" });
		expect((await profileOf(buyer))?.gems).toBe(500);
		expect(await InventoryItemModel.countDocuments({ userId: friend })).toBe(1);
	});

	test("gift key reused for another recipient → 422; same request → replay with stored recipient", async () => {
		const buyer = await makeUser({ credits: 5000 });
		const a = await makeUser();
		const b = await makeUser();
		const card = await makeItem({ function: "Item_Gift10", price: 1000 });
		const k = key();
		await buyGiftCard(buyer, card, String(a), k);
		await expect(buyGiftCard(buyer, card, String(b), k)).rejects.toMatchObject({
			code: "IDEMPOTENCY_KEY_REUSED",
		});
		const again = await buyGiftCard(buyer, card, String(a), k);
		expect(again.replayed).toBe(true);
		expect(again.recipient?.id).toBe(String(a));
		expect((await profileOf(buyer))?.credits).toBe(4000);
		expect(await InventoryItemModel.countDocuments({ userId: b })).toBe(0);
	});

	test("concurrent gift sends with gems for one → exactly one", async () => {
		const buyer = await makeUser({ gems: 1000 });
		const friend = await makeUser();
		const pass = await makeItem({ function: "Item_Plus1", price: 1000 });
		const { ok } = await race(6, () =>
			buyPlusGift(buyer, pass, String(friend), key())
		);
		expect(ok).toHaveLength(1);
		expect((await profileOf(buyer))?.gems).toBe(0);
	});
});

describe("exp packs", () => {
	test("happy path: gems debited with ledger ref, pack in inventory", async () => {
		const userId = await makeUser({ gems: 800 });
		const pack = await makeItem({ function: "Item_ExpPack1", price: 300 });
		const res = await buyExpPack(userId, pack, key());
		expect(res.currency).toBe("gems");
		expect((await profileOf(userId))?.gems).toBe(500);
		expect(await InventoryItemModel.countDocuments({ userId })).toBe(1);
		const [entry] = await ledgerOf(userId, "shop.exppack");
		expect(entry?.refId).toBe(res.purchaseId);
	});

	test("a shop sale discounts the pack: charges price x (1 - sale)", async () => {
		const userId = await makeUser({ gems: 800 });
		const pack = await makeItem({
			function: "Item_ExpPack1",
			price: 300,
			sale: 0.25,
		});
		const res = await buyExpPack(userId, pack, key());
		expect(res.total).toBe(225);
		expect((await profileOf(userId))?.gems).toBe(575);
		expect(await InventoryItemModel.countDocuments({ userId })).toBe(1);
		const [entry] = await ledgerOf(userId, "shop.exppack");
		expect(entry?.delta).toBe(-225);
	});

	test("on sale, a balance under the full price but at the sale price is enough", async () => {
		const userId = await makeUser({ gems: 150 });
		const pack = await makeItem({
			function: "Item_ExpPack1",
			price: 300,
			sale: 0.5,
		});
		await buyExpPack(userId, pack, key());
		expect((await profileOf(userId))?.gems).toBe(0);
		expect(await InventoryItemModel.countDocuments({ userId })).toBe(1);
	});

	test("insufficient gems → nothing granted", async () => {
		const userId = await makeUser({ gems: 299 });
		const pack = await makeItem({ function: "Item_ExpPack1", price: 300 });
		await expect(buyExpPack(userId, pack, key())).rejects.toMatchObject({
			code: "INSUFFICIENT_FUNDS",
		});
		expect((await profileOf(userId))?.gems).toBe(299);
		expect(await InventoryItemModel.countDocuments({ userId })).toBe(0);
	});

	test("non-EXP items are rejected", async () => {
		const userId = await makeUser({ gems: 10_000 });
		const hat = await makeItem({ price: 300 });
		await expect(buyExpPack(userId, hat, key())).rejects.toMatchObject({
			code: "ITEM_NOT_FOUND",
		});
	});

	test("replay + concurrency: same key charges once, different keys capped by balance", async () => {
		const userId = await makeUser({ gems: 600 });
		const pack = await makeItem({ function: "Item_ExpPack1", price: 300 });
		const k = key();
		const same = await race(3, () => buyExpPack(userId, pack, k));
		expect(same.ok.filter((r) => !r.replayed)).toHaveLength(1);
		expect((await profileOf(userId))?.gems).toBe(300);
		const distinct = await race(4, () => buyExpPack(userId, pack, key()));
		expect(distinct.ok).toHaveLength(1);
		expect((await profileOf(userId))?.gems).toBe(0);
	});
});

describe("catalogue", () => {
	test("returns the standard page shape", async () => {
		await makeItem({ name: "Catalog Probe", price: 10 });
		const page = await listCatalog({
			category: "Any",
			limit: 5,
			order: 1,
			page: 1,
			search: "Catalog Probe",
		});
		expect(page).toMatchObject({ limit: 5, page: 1, pages: 1, total: 1 });
		expect(page.items[0]?.name).toContain("Catalog Probe");
	});

	test("a search finds a name with a colour code before every letter", async () => {
		await makeItem({
			name: "#FB8C38Um#f88759a#f58170m#f27b84u#f07496s",
			quality: "Epic",
		});
		const find = async (search: string) =>
			(
				await listCatalog({
					category: "Any",
					limit: 5,
					order: 1,
					page: 1,
					search,
				})
			).total;
		expect(await find("umamus")).toBe(1);
		expect(await find("epic umamus")).toBe(1);
		expect(await find("f88759")).toBe(0);
		// Every word counts, in any order.
		expect(await find("umamus epic")).toBe(1);
		expect(await find("umamus rare")).toBe(0);
	});

	test("Consumable lists tools and Paint Cans, and each kind alone (#1829)", async () => {
		await makeItem({ name: "Kindprobe Drink" });
		await makeItem({ name: "Kindprobe Counter", type: "Strangifier" });
		await makeItem({ name: "Kindprobe Colour", type: "Paint Can" });
		await makeItem({ name: "Kindprobe Trail", type: "Trail" });
		type Kind = Parameters<typeof listCatalog>[0]["kind"];
		const find = async (category: string, kind?: Kind) =>
			(
				await listCatalog({
					category,
					kind,
					limit: 10,
					order: 1,
					page: 1,
					search: "Kindprobe",
				})
			).items
				.map((item) => item.name.replace("Kindprobe ", ""))
				.sort();
		expect(await find("Consumable")).toEqual(["Colour", "Counter", "Drink"]);
		expect(await find("Consumable", "tool")).toEqual(["Counter"]);
		expect(await find("Consumable", "paint")).toEqual(["Colour"]);
		// The old name of one still works, as its kind.
		expect(await find("Naming Tag")).toEqual(["Counter"]);
		expect(await find("Paint Can")).toEqual(["Colour"]);
		// A kind of another category changes nothing.
		expect(await find("Consumable", "hat")).toHaveLength(3);
		expect(await find("Trail", "tool")).toEqual(["Trail"]);
	});

	test("pages without a search are cached per category, order, page and limit; a search reads fresh", async () => {
		clearCache(CATALOG_CACHE_PREFIX);
		const q = { category: "Any", limit: 100, order: 3, page: 1, search: "" };
		const before = await listCatalog(q);
		await makeItem({ name: "Catalog Late Arrival", price: 10 });
		const names = (p: typeof before) => p.items.map((i) => i.name);
		// Same key: served from the cache, the new item is not there yet.
		expect(await listCatalog(q)).toBe(before);
		expect(names(await listCatalog(q))).not.toContain("Catalog Late Arrival");
		// Another key (limit) or a search: read fresh.
		expect(names(await listCatalog({ ...q, limit: 99 }))).toContain(
			"Catalog Late Arrival"
		);
		expect(
			names(await listCatalog({ ...q, search: "Catalog Late Arrival" }))
		).toContain("Catalog Late Arrival");
		clearCache(CATALOG_CACHE_PREFIX);
		expect(names(await listCatalog(q))).toContain("Catalog Late Arrival");
		clearCache(CATALOG_CACHE_PREFIX);
	});
});

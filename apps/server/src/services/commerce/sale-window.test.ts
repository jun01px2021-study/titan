// When a shop item is on sale (#312): the rule at its edges, every list
// without what is not on sale now, and a cart whose sale ended meanwhile.
// Who is refused at each way to buy is in sale-rules.test.ts.
import { beforeEach, describe, expect, test } from "bun:test";

import {
	CartItemModel,
	InventoryItemModel,
	ShopBundleModel,
	ShopDailySaleModel,
	StoreItemModel,
} from "@hype/db";
import { clearCache } from "../stats/cache";
import { getBundle, listBundles } from "./bundles";
import { addToCart, checkoutCart, getCart, setCartQuantity } from "./cart";
import { getItemDetail, listCatalog, listGiftShop } from "./catalog";
import { ensureDailySales, getDailySales } from "./daily-sales";
import { addStoreFavourite, listStoreFavourites } from "./favourites";
import { isOnSaleNow, onSaleFilter, saleStateOf } from "./sale-window";
import { getSeasonal } from "./seasonal";
import { getShopFront } from "./shop-front";
import { makeItem, makeUser, profileOf, setupTestDb } from "./test-helpers";

setupTestDb("sale-window");

const HOUR_MS = 3_600_000;
const key = () => crypto.randomUUID();
const ENDED = { code: "SALE_ENDED", status: 409 };
const NOT_STARTED = { code: "SALE_NOT_STARTED", status: 409 };

const past = () => Date.now() - HOUR_MS;
const soon = () => Date.now() + HOUR_MS;
const setWindow = (id: string, fields: Record<string, number>) =>
	StoreItemModel.updateOne({ _id: id }, { $set: fields });

beforeEach(async () => {
	await Promise.all([
		CartItemModel.deleteMany({}),
		ShopBundleModel.deleteMany({}),
		ShopDailySaleModel.deleteMany({}),
		StoreItemModel.deleteMany({}),
	]);
	clearCache();
});

describe("the rule", () => {
	const NOW = 1_000_000;
	const CASES = [
		{ state: "on", window: {} },
		{ state: "on", window: { saleEndsAt: 0, saleStartsAt: 0 } },
		{ state: "on", window: { saleStartsAt: NOW } },
		{ state: "soon", window: { saleStartsAt: NOW + 1 } },
		{ state: "on", window: { saleEndsAt: NOW + 1 } },
		{ state: "ended", window: { saleEndsAt: NOW } },
		{ state: "on", window: { saleEndsAt: NOW + 1, saleStartsAt: NOW - 1 } },
		{ state: "soon", window: { saleEndsAt: NOW + 9, saleStartsAt: NOW + 1 } },
		{ state: "ended", window: { saleEndsAt: NOW - 1, saleStartsAt: NOW - 9 } },
	];

	test("an item is on sale from its start until just before its end", () => {
		for (const { state, window } of CASES) {
			expect({ state: saleStateOf(window, NOW), window }).toEqual({
				state: state as ReturnType<typeof saleStateOf>,
				window,
			});
		}
	});

	test("the database filter picks the same items", async () => {
		const ids = await Promise.all(
			CASES.map(({ window }) => makeItem({ ...window }))
		);
		// Rows from before the fields existed.
		await StoreItemModel.collection.updateOne(
			{ name: { $exists: true } },
			{ $unset: { saleEndsAt: "", saleStartsAt: "" } }
		);
		const rows = await StoreItemModel.find({ _id: { $in: ids } }).lean();
		const found = await StoreItemModel.find(onSaleFilter(NOW), { _id: 1 });
		expect(found.map((row) => String(row._id)).sort()).toEqual(
			rows
				.filter((row) => isOnSaleNow(row, NOW))
				.map((row) => String(row._id))
				.sort()
		);
	});
});

describe("the lists of the shop", () => {
	const makeThree = async (fields: Record<string, unknown> = {}) => {
		await makeItem({ ...fields, name: "Ended", saleEndsAt: past() });
		await makeItem({ ...fields, name: "Later", saleStartsAt: soon() });
		return makeItem({
			...fields,
			name: "Open",
			saleEndsAt: soon(),
			saleStartsAt: past(),
		});
	};
	const names = (items: readonly { name: string }[]) =>
		items.map((item) => item.name);

	test("the catalogue, its search and the front page show what is on sale", async () => {
		await makeThree();
		const query = { category: "Any", limit: 60, order: 1, page: 1 };
		expect(names((await listCatalog({ ...query, search: "" })).items)).toEqual([
			"Open",
		]);
		expect(
			names((await listCatalog({ ...query, search: "Ended" })).items)
		).toEqual([]);
		expect(names((await getShopFront()).newItems)).toEqual(["Open"]);
	});

	test("gift cards follow it too", async () => {
		await makeThree({ function: "Item_Gift10" });
		expect(names((await listGiftShop()).giftcards)).toEqual(["Open"]);
	});

	test("the link of an item that ended still opens, but it cannot be bought", async () => {
		const id = await makeItem({ saleEndsAt: past() });
		expect((await getItemDetail(id)).purchasable).toBe(false);
		await setWindow(id, { saleEndsAt: soon() });
		expect((await getItemDetail(id)).purchasable).toBe(true);
	});

	test("a favourite leaves the list and keeps its star", async () => {
		const userId = await makeUser();
		const id = await makeItem();
		await addStoreFavourite(userId, id);
		await setWindow(id, { saleEndsAt: past() });
		const { itemIds, items } = await listStoreFavourites(userId);
		expect(itemIds).toEqual([id]);
		expect(items).toEqual([]);
	});

	test("a bundle is not sold while one of its items is not", async () => {
		const id = await makeItem({ saleStartsAt: soon() });
		await ShopBundleModel.create({
			items: [
				{ itemId: await makeItem(), quantity: 1 },
				{ itemId: id, quantity: 1 },
			],
			name: "Winter",
			price: 800,
			slug: "winter",
		});
		expect(await listBundles()).toEqual([]);
		await expect(getBundle("winter")).rejects.toMatchObject({ status: 404 });
		await setWindow(id, { saleStartsAt: past() });
		clearCache();
		expect(await listBundles()).toHaveLength(1);
	});

	test("a daily deal whose sale ends today leaves the deals", async () => {
		const id = await makeItem({ price: 999 });
		await ensureDailySales({ now: new Date() });
		expect((await getDailySales()).items.map((item) => item.id)).toEqual([id]);
		await setWindow(id, { saleEndsAt: past() });
		expect((await getDailySales()).items).toEqual([]);
	});
});

describe("the Seasonal section", () => {
	test("holds what is on sale until a set moment, the first to end on top", async () => {
		await makeItem({ name: "Always" });
		await makeItem({ name: "Ended", saleEndsAt: past() });
		await makeItem({ name: "Released", saleStartsAt: past() });
		await makeItem({
			name: "Later",
			saleEndsAt: soon() + HOUR_MS,
			saleStartsAt: soon(),
		});
		await makeItem({ name: "Second", saleEndsAt: soon() + HOUR_MS });
		const endsAt = soon();
		await makeItem({ name: "First", saleEndsAt: endsAt });
		const now = new Date();
		const { seasonal, secondsLeft } = await getSeasonal(now);
		expect(seasonal.items.map((item) => item.name)).toEqual([
			"First",
			"Second",
		]);
		expect(seasonal.items[0]?.saleRules?.endsAt).toBe(
			new Date(endsAt).toISOString()
		);
		expect(seasonal.now).toBe(now.toISOString());
		expect(secondsLeft).toBe((endsAt - now.getTime()) / 1000);
	});

	test("is empty without such an item", async () => {
		await makeItem();
		expect((await getSeasonal()).seasonal.items).toEqual([]);
	});

	test("an item leaves at its end, also from the shared answer", async () => {
		const endsAt = Date.now() + HOUR_MS;
		await makeItem({ saleEndsAt: endsAt });
		expect((await getSeasonal()).seasonal.items).toHaveLength(1);
		const { seasonal } = await getSeasonal(new Date(endsAt));
		expect(seasonal.items).toEqual([]);
	});
});

describe("a cart", () => {
	/** A cart with one item for 500 and one for 300 whose sale just ended. */
	const cartWithEnded = async () => {
		const userId = await makeUser({ credits: 5000 });
		const kept = await makeItem({ price: 500 });
		const ended = await makeItem({ price: 300 });
		await addToCart(userId, kept);
		await addToCart(userId, ended, 2);
		await setWindow(ended, { saleEndsAt: past() });
		return { ended, kept, userId };
	};

	test("does not take an item that is not on sale", async () => {
		const userId = await makeUser();
		await expect(
			addToCart(userId, await makeItem({ saleEndsAt: past() }))
		).rejects.toMatchObject(ENDED);
		await expect(
			addToCart(userId, await makeItem({ saleStartsAt: soon() }))
		).rejects.toMatchObject(NOT_STARTED);
		expect(await CartItemModel.countDocuments({ userId })).toBe(0);
	});

	test("names what ended and leaves it out of the total", async () => {
		const { ended, kept, userId } = await cartWithEnded();
		const cart = await getCart(userId);
		expect(cart.lines.map((line) => line.item.id)).toEqual([kept]);
		expect(cart).toMatchObject({ count: 1, total: 500 });
		expect(cart.ended?.map(({ item }) => item.id)).toEqual([ended]);
		expect(cart.ended?.[0]?.quantity).toBe(2);
	});

	test("has no such list when everything is on sale", async () => {
		const userId = await makeUser();
		await addToCart(userId, await makeItem({ saleEndsAt: soon() }));
		expect(await getCart(userId)).not.toHaveProperty("ended");
	});

	test("no more of an ended item, but it can be taken out", async () => {
		const { ended, userId } = await cartWithEnded();
		await expect(setCartQuantity(userId, ended, 3)).rejects.toMatchObject(
			ENDED
		);
		await setCartQuantity(userId, ended, 0);
		expect(await getCart(userId)).not.toHaveProperty("ended");
	});

	test("pays the rest when the buyer saw the total without it", async () => {
		const { ended, userId } = await cartWithEnded();
		const paid = await checkoutCart(userId, key(), null, false, 500);
		expect(paid.total).toBe(500);
		expect((await profileOf(userId))?.credits).toBe(4500);
		expect(await InventoryItemModel.countDocuments({ userId })).toBe(1);
		expect(await CartItemModel.countDocuments({ itemId: ended, userId })).toBe(
			2
		);
	});

	test("charges nothing when the buyer still saw it in the total", async () => {
		const { userId } = await cartWithEnded();
		await expect(
			checkoutCart(userId, key(), null, false, 1100)
		).rejects.toMatchObject(ENDED);
		expect((await profileOf(userId))?.credits).toBe(5000);
		expect(await InventoryItemModel.countDocuments({ userId })).toBe(0);
		expect(await CartItemModel.countDocuments({ userId })).toBe(3);
	});

	test("charges nothing when everything in it ended", async () => {
		const userId = await makeUser({ credits: 5000 });
		const itemId = await makeItem();
		await addToCart(userId, itemId);
		await setWindow(itemId, { saleEndsAt: past() });
		await expect(
			checkoutCart(userId, key(), null, false, 0)
		).rejects.toMatchObject(ENDED);
		expect((await profileOf(userId))?.credits).toBe(5000);
	});
});

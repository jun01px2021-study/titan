// No game menu sells an item that gives a random item (titantf/titan#1770):
// `!buy` and the in-game cart are refused, and nothing is charged.
import {
	beforeAll,
	beforeEach,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import {
	CartItemModel,
	InventoryItemModel,
	LedgerEntryModel,
	ShopPurchaseModel,
} from "@hype/db";

import type { App } from "../../../app";
import { setupGameTests } from "../testing/setup";
import { createSimServer } from "../testing/sim";
import {
	A,
	BASKET,
	CHEST,
	join,
	only,
	profileOf,
	resetStore,
	STACK,
	STORE_MODELS,
	seedCatalog,
} from "./test-kit";

let app: App;

setDefaultTimeout(30_000);

beforeAll(async () => {
	app = await setupGameTests([...STORE_MODELS]);
}, 120_000);

beforeEach(resetStore);

test.each([
	["Stack of Chests", STACK, 2000],
	["Basket of Eggs", BASKET, 2000],
	["chest", CHEST, 300],
])("a %s cannot be bought or put in the cart in game", async (_, id, price) => {
	await seedCatalog();
	const sim = await createSimServer(app);
	await join(sim, A, 100_000);
	const debits = await LedgerEntryModel.countDocuments();
	const buy = sim.emit(
		"store.purchase",
		A,
		{ expectedUnitPriceCents: price, itemRef: String(id), quantity: 1 },
		{ immediate: true }
	);
	const cart = sim.emit("store.cart.add", A, { itemRef: String(id) });
	const { results } = await sim.flush();
	expect(only(results, sim, buy.seq).code).toBe("NOT_PURCHASABLE");
	expect(only(results, sim, cart.seq).code).toBe("NOT_PURCHASABLE");
	expect((await profileOf(A))?.credits).toBe(100_000);
	expect(await LedgerEntryModel.countDocuments()).toBe(debits);
	expect(await ShopPurchaseModel.countDocuments()).toBe(0);
	expect(await CartItemModel.countDocuments()).toBe(0);
	expect(await InventoryItemModel.countDocuments()).toBe(0);
});

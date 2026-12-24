// The in-game shop and the sale window of an item (#312): a server's cached
// catalogue is told when a sale starts or ends, though nobody wrote the item.
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";

import { StoreItemModel } from "@hype/db";

import { setupGameTests } from "../testing/setup";
import { catalogPage, catalogSection, clearCatalogCache } from "./catalog";
import { resetStore, STORE_MODELS, seedItems } from "./test-kit";

const HOUR = 3600;
const ITEM = 7001;
const OTHER = 7002;

setDefaultTimeout(30_000);

beforeAll(async () => {
	await setupGameTests([...STORE_MODELS]);
}, 120_000);

beforeEach(async () => {
	await resetStore();
	await seedItems([
		{ legacyId: ITEM, price: 500 },
		{ legacyId: OTHER, price: 500 },
	]);
});

/** Set a window as if staff had written it two hours ago. */
async function setWindow(fields: Record<string, number>) {
	const updatedAt = new Date(Date.now() - 2 * HOUR * 1000);
	await StoreItemModel.collection.updateMany({}, { $set: { updatedAt } });
	await StoreItemModel.collection.updateOne(
		{ legacyId: ITEM },
		{ $set: fields }
	);
	clearCatalogCache();
}

const nowSeconds = () => Math.floor(Date.now() / 1000);

describe("the in-game catalogue", () => {
	test("leaves an item out before its start and after its end", async () => {
		for (const window of [
			{ saleEndsAt: Date.now() - 1000 },
			{ saleStartsAt: Date.now() + HOUR * 1000 },
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one window after another
			await setWindow({ saleEndsAt: 0, saleStartsAt: 0, ...window });
			const page = await catalogPage({ limit: 50, page: 0 });
			expect(page.items.map((item) => item.id)).toEqual([String(OTHER)]);
			expect((await catalogSection()).count).toBe(1);
		}
	});

	test("an ended sale raises the rev and is gone in the next update", async () => {
		const endedAt = nowSeconds() - 60;
		await setWindow({ saleEndsAt: endedAt * 1000 });
		expect((await catalogSection()).rev).toBe(endedAt);
		const page = await catalogPage({
			limit: 50,
			page: 0,
			since: nowSeconds() - HOUR,
		});
		expect(page.items).toHaveLength(1);
		expect(page.items[0]).toMatchObject({ gone: true, id: String(ITEM) });
	});

	test("a sale that started comes back in the next update", async () => {
		const startedAt = nowSeconds() - 60;
		await setWindow({ saleStartsAt: startedAt * 1000 });
		expect((await catalogSection()).rev).toBe(startedAt);
		const page = await catalogPage({
			limit: 50,
			page: 0,
			since: nowSeconds() - HOUR,
		});
		expect(page.items.map((item) => item.id)).toEqual([String(ITEM)]);
		expect(page.items[0]).not.toHaveProperty("gone");
	});
});

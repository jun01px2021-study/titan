/// <reference types="bun" />
// Which links an item gets (#1619): the places that have it, each opening the
// item itself, and never the page you are already on.
import { describe, expect, test } from "bun:test";
import type { ItemPlaces } from "@hype/contracts/item-places";

import { placeTiles, tileSpan } from "./place-tiles";

const ID = "6b17c15cc0fdef37b62cd290";
const ITEM = { itemId: ID, name: "Party Hat", serial: 12_045 };
const NOWHERE: ItemPlaces = {
	book: null,
	howToGet: null,
	itemId: ID,
	market: null,
	owned: 0,
	shop: null,
};
const EVERYWHERE: ItemPlaces = {
	book: { collected: true, copyId: null, xp: 50 },
	howToGet: null,
	itemId: ID,
	market: { listed: 2, lowest: 450 },
	owned: 3,
	shop: `/shop?item=${ID}`,
};

const labels = (...args: Parameters<typeof placeTiles>) =>
	placeTiles(...args).map(({ label }) => label);
const hrefs = (...args: Parameters<typeof placeTiles>) =>
	placeTiles(...args).map(({ href }) => href);

describe("the links of an item", () => {
	test("catalog and history are there before the answer, and stay first", () => {
		expect(labels(ITEM, undefined, null)).toEqual(["Catalog", "History"]);
		expect(labels(ITEM, NOWHERE, null)).toEqual(["Catalog", "History"]);
		expect(labels(ITEM, EVERYWHERE, null).slice(0, 2)).toEqual([
			"Catalog",
			"History",
		]);
	});

	test("every place opens the item, in two rows of three at most", () => {
		const all = hrefs(ITEM, EVERYWHERE, null);
		expect(all).toHaveLength(6);
		expect(all.slice(1)).toEqual([
			"/item/12045",
			`/inventory?item=${ID}`,
			`/shop?item=${ID}`,
			`/market/${ID}`,
			`/collection?item=${ID}`,
		]);
		expect(all[0]).toContain("/items/");
	});

	test("the page you are on is left out", () => {
		for (const [here, gone] of [
			["/inventory", "Inventory"],
			["/shop", "Shop"],
			[`/market/${ID}`, "Market"],
			["/collection", "Book"],
			["/item/12045", "History"],
		] as const) {
			const left = labels(ITEM, EVERYWHERE, here);
			expect(left).toHaveLength(5);
			expect(left).not.toContain(gone);
		}
		// Another item's market page is not this item's.
		expect(labels(ITEM, EVERYWHERE, "/market/other")).toContain("Market");
	});

	test("a copy that can go in the book leaves its place to that action", () => {
		const book = { collected: false, copyId: "copy", xp: 50 };
		expect(labels(ITEM, { ...EVERYWHERE, book }, null)).not.toContain("Book");
	});

	test("how many you own and the lowest price", () => {
		const tiles = placeTiles(ITEM, EVERYWHERE, null);
		const detail = (label: string) =>
			tiles.find((tile) => tile.label === label)?.detail;
		expect(detail("Inventory")).toBe("x3");
		expect(detail("Market")).toContain("4.50");
		const none = { ...EVERYWHERE, market: { listed: 0, lowest: null } };
		expect(
			placeTiles(ITEM, none, null).find((t) => t.label === "Market")?.detail
		).toBeUndefined();
	});

	test("a gift is in the gift shop", () => {
		const gift = { ...NOWHERE, shop: `/gifts?item=${ID}` };
		expect(labels(ITEM, gift, null)).toContain("Gift shop");
	});

	test("a hidden present gives nothing away", () => {
		const hidden = { itemId: "", name: "Present", serial: null };
		expect(placeTiles(hidden, undefined, null)).toEqual([]);
	});

	test("no row ends in an empty place, whatever the number of tiles", () => {
		for (const count of [1, 2, 3, 4, 5, 6]) {
			const spans = Array.from({ length: count }, (_, i) =>
				Number(tileSpan(i, count).slice("col-span-".length))
			);
			let row = 0;
			for (const span of spans) {
				row = row === 6 ? span : row + span;
				expect(row).toBeLessThanOrEqual(6);
			}
			expect(row).toBe(6);
		}
	});
});

// When the site sells an item, and when it holds it back (#524).
import { describe, expect, test } from "bun:test";

import { nextSale, SALE_MAX_AGE_MS, saleScrapOf } from "./sale-price";

const NOW = Date.UTC(2026, 11, 23);
const DAY_MS = 86_400_000;

/** The row after readings at these prices, one a day, the last one today. */
const after = (...scraps: (number | null)[]) => {
	let row: Partial<ReturnType<typeof nextSale>> = {};
	for (const [index, scrap] of scraps.entries()) {
		row = nextSale(
			row,
			scrap === null ? null : { listings: 9, scrap },
			NOW - (scraps.length - 1 - index) * DAY_MS
		);
	}
	return { ...row, fetchedAt: new Date(NOW) };
};

describe("the price the site sells at", () => {
	test("is the last reading, also after a small drop or a rise", () => {
		expect(saleScrapOf(after(100), NOW)).toBe(100);
		expect(saleScrapOf(after(100, 80), NOW)).toBe(80);
		expect(saleScrapOf(after(100, 300), NOW)).toBe(300);
	});

	test("is held back after a sharp drop, at once or in steps", () => {
		expect(saleScrapOf(after(100, 60), NOW)).toBeUndefined();
		expect(saleScrapOf(after(100, 80, 65), NOW)).toBeUndefined();
		expect(saleScrapOf(after(100, null, 60), NOW)).toBeUndefined();
		expect(saleScrapOf(after(100, 60, 75), NOW)).toBe(75);
	});

	test("a lower price that lasts two weeks is the new one", () => {
		const low = Array.from({ length: 15 }, () => 60);
		expect(saleScrapOf(after(100, ...low.slice(1)), NOW)).toBeUndefined();
		expect(saleScrapOf(after(100, ...low), NOW)).toBe(60);
	});

	test("is unknown without a reading, or with an old one", () => {
		expect(saleScrapOf(undefined, NOW)).toBeUndefined();
		expect(saleScrapOf({ fetchedAt: new Date(NOW) }, NOW)).toBeUndefined();
		expect(saleScrapOf(after(100, null), NOW)).toBeUndefined();
		expect(saleScrapOf(after(100), NOW + SALE_MAX_AGE_MS + 1)).toBeUndefined();
	});
});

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
		expect(saleScrapOf(after(100, 100), NOW)).toBe(100);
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

	test("one low reading is not the new price, however old the highest is", () => {
		const usual = Array.from({ length: 14 }, () => 95);
		for (const days of [13, 14, 15, 30]) {
			const row = after(100, ...Array.from({ length: days }, () => 95), 30);
			expect(saleScrapOf(row, NOW)).toBeUndefined();
		}
		// Days without a price do not make the old ones count less.
		const gap = Array.from({ length: 20 }, () => null);
		expect(saleScrapOf(after(...usual, ...gap, 30), NOW)).toBeUndefined();
	});

	test("several readings on one day are one day, at its highest", () => {
		let row: Partial<ReturnType<typeof nextSale>> = after(100, 100);
		for (let hour = 1; hour < 20; hour += 1) {
			row = nextSale(row, { listings: 9, scrap: 30 }, NOW + hour * 3_600_000);
		}
		const later = NOW + 20 * 3_600_000;
		expect(row.saleHighs?.map(({ scrap }) => scrap)).toEqual([100, 100]);
		expect(
			saleScrapOf({ ...row, fetchedAt: new Date(later) }, later)
		).toBeUndefined();
	});

	test("a first reading is shown, and sells once a second one is a day later", () => {
		expect(saleScrapOf(after(100), NOW)).toBeUndefined();
		expect(saleScrapOf(after(100), NOW, true)).toBe(100);
		expect(saleScrapOf(after(100, 60), NOW, true)).toBeUndefined();
		const soon = NOW + DAY_MS - 1;
		const row = nextSale(after(100), { listings: 9, scrap: 100 }, soon);
		expect(
			saleScrapOf({ ...row, fetchedAt: new Date(soon) }, soon)
		).toBeUndefined();
	});

	test("is unknown without a reading, or with an old one", () => {
		expect(saleScrapOf(undefined, NOW)).toBeUndefined();
		expect(saleScrapOf({ fetchedAt: new Date(NOW) }, NOW)).toBeUndefined();
		expect(saleScrapOf(after(100, null), NOW)).toBeUndefined();
		expect(
			saleScrapOf(after(100, 100), NOW + SALE_MAX_AGE_MS + 1)
		).toBeUndefined();
	});
});

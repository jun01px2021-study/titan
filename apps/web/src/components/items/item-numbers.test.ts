import { describe, expect, test } from "bun:test";
import type { ItemNumbers } from "@hype/contracts/item-sales";

import { itemNumberLines } from "./item-numbers";

const numbers = (
	copies: number,
	owners: number,
	shop: { total: number; week: number } | null
): ItemNumbers => ({
	circulation: { copies, owners },
	sales: {
		market: null,
		shop: shop && { ...shop, days: [], since: "2026-12-13T08:00:00.000Z" },
	},
});

describe("the lines about an item's sales", () => {
	test("this week, since the first order, and who has it", () => {
		const sold = { total: 200, week: 193 };
		expect(itemNumberLines(numbers(1234, 567, sold))).toEqual([
			"193 sold this week · 200 since Dec 13, 2026",
			"1,234 exist · 567 players own it",
		]);
	});

	test("a week without a sale leaves the week out", () => {
		expect(itemNumberLines(numbers(1, 1, { total: 3, week: 0 }))).toEqual([
			"3 sold since Dec 13, 2026",
			"1 exists · 1 player owns it",
		]);
	});

	test("nothing sold and none in play say nothing", () => {
		expect(itemNumberLines(numbers(0, 0, null))).toEqual([]);
	});
});

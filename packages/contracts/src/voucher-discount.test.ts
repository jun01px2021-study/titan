import { describe, expect, test } from "bun:test";

import {
	discountedPrices,
	type VoucherRule,
	voucherDiscount,
} from "./voucher-discount";

const rule = (over: Partial<VoucherRule> = {}): VoucherRule => ({
	itemIds: [],
	kind: "percent",
	value: 10,
	...over,
});
const sum = (prices: number[]) => prices.reduce((all, price) => all + price, 0);

describe("voucherDiscount", () => {
	const lines = [
		{ itemId: "hat", price: 1000, quantity: 2 },
		{ itemId: "trail", price: 500, quantity: 1 },
	];

	test("a percentage of what the items cost, in whole cents", () => {
		expect(voucherDiscount(rule(), lines)).toBe(250);
		expect(
			voucherDiscount(rule({ value: 33 }), [
				{ itemId: "hat", price: 99, quantity: 1 },
			])
		).toBe(33);
	});

	test("only the items it counts for", () => {
		expect(voucherDiscount(rule({ itemIds: ["trail"] }), lines)).toBe(50);
		expect(voucherDiscount(rule({ itemIds: ["other"] }), lines)).toBe(0);
		expect(voucherDiscount(rule(), [])).toBe(0);
	});

	test("never more than those items cost", () => {
		const fixed = rule({ itemIds: ["trail"], kind: "fixed", value: 99_999 });
		expect(voucherDiscount(fixed, lines)).toBe(500);
		expect(voucherDiscount(rule({ value: 100 }), lines)).toBe(2500);
	});
});

describe("discountedPrices", () => {
	test("each copy takes its part of the discount", () => {
		const copies = [
			{ itemId: "hat", price: 1000 },
			{ itemId: "hat", price: 1000 },
			{ itemId: "trail", price: 500 },
		];
		expect(discountedPrices(rule(), copies, 250)).toEqual([900, 900, 450]);
	});

	test("copies it does not count for keep their price", () => {
		const copies = [
			{ itemId: "hat", price: 1000 },
			{ itemId: "trail", price: 500 },
		];
		expect(discountedPrices(rule({ itemIds: ["trail"] }), copies, 50)).toEqual([
			1000, 450,
		]);
	});

	test("the parts add up exactly and no price goes below 0", () => {
		const prices = [1, 1, 1, 7, 99, 333, 1, 5000, 2];
		const copies = prices.map((price) => ({ itemId: "hat", price }));
		const cost = sum(prices);
		for (let discount = 0; discount <= cost; discount += 1) {
			const paid = discountedPrices(rule(), copies, discount);
			expect(sum(paid)).toBe(cost - discount);
			expect(Math.min(...paid)).toBeGreaterThanOrEqual(0);
			expect(paid.every((price, i) => price <= (prices[i] ?? 0))).toBe(true);
		}
	});
});

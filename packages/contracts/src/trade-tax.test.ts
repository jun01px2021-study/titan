/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { tradeTaxInputSchema } from "./trade-tax";
import {
	afterTradeTax,
	TRADE_TAX_MAX,
	tradeTax,
	tradeTaxOf,
} from "./trade-tax-limits";

describe("the tax on one amount", () => {
	test("is rounded down, so a part of a cent or gem is never taken", () => {
		expect(tradeTax(99, 5)).toBe(4);
		expect(tradeTax(19, 5)).toBe(0);
		expect(tradeTax(20, 5)).toBe(1);
		expect(tradeTax(1, 50)).toBe(0);
		expect(tradeTax(1000, 5)).toBe(50);
	});

	test("is nothing at 0%", () => {
		expect(tradeTax(123_456, 0)).toBe(0);
		expect(tradeTaxOf({ credits: 1000, gems: 50 })).toEqual({
			credits: 0,
			gems: 0,
		});
	});

	test("counts each currency on its own and keeps the rest of the side", () => {
		const side = { credits: 999, gems: 15, items: ["hat"] };
		expect(tradeTaxOf(side, 10)).toEqual({ credits: 99, gems: 1 });
		expect(afterTradeTax(side, 10)).toEqual({
			credits: 900,
			gems: 14,
			items: ["hat"],
		});
	});
});

test("staff set a whole percent up to the limit, with a reason", () => {
	const ok = (percent: number, reason = "less inflation") =>
		tradeTaxInputSchema.safeParse({ percent, reason }).success;
	expect(ok(0)).toBe(true);
	expect(ok(TRADE_TAX_MAX)).toBe(true);
	expect(ok(TRADE_TAX_MAX + 1)).toBe(false);
	expect(ok(-1)).toBe(false);
	expect(ok(2.5)).toBe(false);
	expect(ok(5, "")).toBe(false);
});

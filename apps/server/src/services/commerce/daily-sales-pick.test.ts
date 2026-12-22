// The rules of the daily shop deals: which items and how much off.
import { describe, expect, test } from "bun:test";

import { DAILY_SALE_DEFAULTS } from "@hype/contracts/daily-sales";

import {
	dayBounds,
	dayKey,
	discountSteps,
	pickDailySales,
	rollDiscount,
} from "./daily-sales-pick";

const first = () => 0;
const last = (n: number) => n - 1;
const items = (count: number, type: string) =>
	Array.from({ length: count }, (_, i) => ({ id: `${type}-${i}`, type }));

describe("the day", () => {
	test("runs from 00:00 UTC to the next 00:00 UTC", () => {
		expect(dayKey(new Date("2031-05-01T23:59:59.999Z"))).toBe("2031-05-01");
		expect(dayKey(new Date("2031-05-02T00:00:00.000Z"))).toBe("2031-05-02");
		const { endsAt, startsAt } = dayBounds("2031-05-31");
		expect(startsAt.toISOString()).toBe("2031-05-31T00:00:00.000Z");
		expect(endsAt.toISOString()).toBe("2031-06-01T00:00:00.000Z");
	});
});

describe("the discount", () => {
	test("is modest by default: 10% to 25%", () => {
		expect(discountSteps(DAILY_SALE_DEFAULTS)).toEqual([10, 15, 20, 25]);
	});

	test("the smallest is the most common, the largest the rarest", () => {
		const steps = [10, 15, 20, 25];
		const rolls = Array.from({ length: 10 }, (_, i) =>
			rollDiscount(steps, () => i)
		);
		expect(rolls).toEqual([10, 10, 10, 10, 15, 15, 15, 20, 20, 25]);
	});
});

describe("the items", () => {
	test("as many as asked, each once, the first with the largest discount", () => {
		const picks = pickDailySales(
			[...items(9, "Hat"), ...items(9, "Trail"), ...items(9, "Tag")],
			DAILY_SALE_DEFAULTS,
			last
		);
		expect(picks).toHaveLength(6);
		expect(new Set(picks.map((p) => p.id)).size).toBe(6);
		expect(picks[0]?.percent).toBe(25);
		for (const { percent } of picks) {
			expect([10, 15, 20, 25]).toContain(percent);
		}
	});

	test("one type takes a third at most while others are left", () => {
		const picks = pickDailySales(
			[...items(50, "Hat"), ...items(3, "Trail"), ...items(3, "Tag")],
			DAILY_SALE_DEFAULTS,
			first
		);
		expect(picks.filter((p) => p.id.startsWith("Hat"))).toHaveLength(2);
		// With only one type the day is still full.
		expect(
			pickDailySales(items(50, "Hat"), DAILY_SALE_DEFAULTS, first)
		).toHaveLength(6);
	});

	test("recent deals come back only when nothing else is left", () => {
		const pool = items(8, "Hat");
		const recent = new Set(["Hat-0", "Hat-1"]);
		const picks = pickDailySales(pool, DAILY_SALE_DEFAULTS, first, recent);
		expect(picks.some((p) => recent.has(p.id))).toBe(false);
		expect(
			pickDailySales(pool.slice(0, 2), DAILY_SALE_DEFAULTS, first, recent)
		).toHaveLength(2);
		expect(pickDailySales([], DAILY_SALE_DEFAULTS, first)).toEqual([]);
	});
});

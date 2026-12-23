import { describe, expect, test } from "bun:test";

import { supplyPageAt, supplyTabAt, supplyTabs } from "./supply-tabs";

const ALL = supplyTabs({ daily: true, signedIn: true });

describe("supplyTabs", () => {
	test("Daily needs picks and My orders a signed-in player", () => {
		expect(ALL).toEqual(["daily", "exclusives", "stock", "orders"]);
		expect(supplyTabs({ daily: false, signedIn: false })).toEqual([
			"exclusives",
			"stock",
		]);
	});
});

describe("the tab of an address", () => {
	test("each tab has a page of its own", () => {
		expect(supplyPageAt("/supply")).toBe("daily");
		expect(supplyTabAt("/supply", ALL)).toBe("daily");
		expect(supplyTabAt("/supply/exclusives", ALL)).toBe("exclusives");
		expect(supplyTabAt("/supply/stock", ALL)).toBe("stock");
		expect(supplyTabAt("/supply/my-orders", ALL)).toBe("orders");
	});

	test("falls back to the first tab shown", () => {
		const visitor = supplyTabs({ daily: false, signedIn: false });
		expect(supplyTabAt("/supply", visitor)).toBe("exclusives");
		expect(supplyTabAt("/supply/my-orders", visitor)).toBe("exclusives");
		expect(supplyTabAt("/supply/no-such-tab", ALL)).toBe("daily");
	});
});

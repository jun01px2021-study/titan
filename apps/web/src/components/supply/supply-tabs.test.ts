import { describe, expect, test } from "bun:test";
import { supplyTabFrom, supplyTabs, withSupplyTab } from "./supply-tabs";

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

describe("supplyTabFrom", () => {
	test("opens the tab in the address", () => {
		expect(supplyTabFrom("stock", ALL)).toBe("stock");
		expect(supplyTabFrom(" Orders ", ALL)).toBe("orders");
	});

	test("falls back to the first tab shown", () => {
		expect(supplyTabFrom(null, ALL)).toBe("daily");
		expect(supplyTabFrom("nope", ALL)).toBe("daily");
		const visitor = supplyTabs({ daily: false, signedIn: false });
		expect(supplyTabFrom("orders", visitor)).toBe("exclusives");
		expect(supplyTabFrom("daily", visitor)).toBe("exclusives");
	});
});

describe("withSupplyTab", () => {
	test("sets the tab and keeps the other parameters", () => {
		expect(withSupplyTab("?ref=x", "stock", ALL)).toBe("?ref=x&tab=stock");
	});

	test("the first tab has a plain address", () => {
		expect(withSupplyTab("?tab=stock", "daily", ALL)).toBe("");
		expect(withSupplyTab("?tab=stock&ref=x", "daily", ALL)).toBe("?ref=x");
	});
});

/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { canList, inventoryCountsLabel, listRefusal } from "./inventory";

describe("canList", () => {
	test("favourited items are not listable (server rejects FAVOURITE)", () => {
		expect(canList({ favourite: true })).toBe(false);
		expect(canList({ favourite: false })).toBe(true);
	});

	test("an item that cannot be sold is not listable and says why (#530)", () => {
		const market = "This item cannot be sold on the Marketplace.";
		expect(listRefusal({ favourite: false, refusals: { market } })).toBe(
			market
		);
		// Another way out being closed does not stop a listing.
		expect(
			canList({
				favourite: false,
				refusals: { gift: "This item cannot be given." },
			})
		).toBe(true);
	});
});

describe("inventoryCountsLabel", () => {
	test("items and copies in games, no slot count", () => {
		const label = inventoryCountsLabel({ held: 2, total: 6 });
		expect(label).toBe("6 items · 2 in games");
		expect(label).not.toContain("slot");
		expect(inventoryCountsLabel({ held: 0, total: 1 })).toBe(
			"1 item · 0 in games"
		);
		expect(
			inventoryCountsLabel({ held: 0, total: 1200 }, (n) =>
				n.toLocaleString("en-US")
			)
		).toBe("1,200 items · 0 in games");
	});
});

/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import {
	categoryFromParam,
	filtersFromParams,
	inventoryCategories,
	withCategory,
	withFilters,
} from "./category-url";

describe("the inventory's category in the address", () => {
	test("reads a category whatever its case, and the old links' names", () => {
		expect(categoryFromParam("Chest", true)).toBe("Chest");
		expect(categoryFromParam("chests", true)).toBe("Chest");
		expect(categoryFromParam("cosmetics", true)).toBe("Cosmetics");
		expect(categoryFromParam("name tag", true)).toBe("Name Tag");
	});

	test("no category or an unknown one shows every item", () => {
		for (const param of [null, undefined, "", "nonsense"]) {
			expect(categoryFromParam(param, true)).toBe("Any");
		}
	});

	test("Cosmetics is on your own backpack only", () => {
		expect(categoryFromParam("cosmetics", false)).toBe("Any");
		expect(inventoryCategories(false)).not.toContain("Cosmetics");
		expect(inventoryCategories(true).slice(0, 3)).toEqual([
			"Any",
			"Cosmetics",
			"Chest",
		]);
	});

	test("every category is listed once", () => {
		for (const mine of [true, false]) {
			const all = inventoryCategories(mine);
			expect(new Set(all).size).toBe(all.length);
			expect(all).toContain("Chest");
		}
	});

	test("setting a category keeps the rest of the address", () => {
		expect(withCategory("", "Chest")).toBe("?category=Chest");
		expect(withCategory("mode=sell", "Name Tag")).toBe(
			"?mode=sell&category=Name+Tag"
		);
		expect(withCategory("category=Chest&mode=sell", "Any")).toBe("?mode=sell");
		expect(withCategory("category=Chest", "Any")).toBe("");
	});
});

describe("the inventory's search and filters in the address", () => {
	const DEFAULTS = { fresh: false, order: 1, search: "" };

	test("what is written is what Back reads", () => {
		for (const filters of [
			DEFAULTS,
			{ fresh: false, order: 3, search: "party hat" },
			{ fresh: true, order: 8, search: "50% & more" },
		]) {
			const address = withFilters("", filters);
			expect(filtersFromParams(new URLSearchParams(address))).toEqual(filters);
		}
	});

	test("the default view leaves the address clean", () => {
		expect(withFilters("", DEFAULTS)).toBe("");
		expect(withFilters("q=hat&sort=3&new=1", DEFAULTS)).toBe("");
		expect(withFilters("", { ...DEFAULTS, search: "  " })).toBe("");
	});

	test("the category and the mode stay", () => {
		expect(
			withFilters("category=Trail&mode=sell", { ...DEFAULTS, search: "hat" })
		).toBe("?category=Trail&mode=sell&q=hat");
		expect(withCategory("q=hat&sort=3", "Trail")).toBe(
			"?q=hat&sort=3&category=Trail"
		);
	});

	test("an unknown sort is the default one", () => {
		for (const sort of ["", "0", "9", "1.5", "name"]) {
			expect(filtersFromParams(new URLSearchParams({ sort })).order).toBe(1);
		}
	});
});

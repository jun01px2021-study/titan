/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import { inventoryCategories } from "./category-url";
import { countedCategories } from "./type-counts";

const facets = {
	locked: 2,
	qualities: [],
	tradable: 3,
	types: [
		{ count: 3, value: "Trail" },
		{ count: 2, value: "Medal" },
	],
};

describe("the counts on the inventory's type chips", () => {
	test("types with items come first, the empty ones after", () => {
		const { categories, counts } = countedCategories(
			inventoryCategories(false),
			facets
		);
		expect(categories.slice(0, 3)).toEqual(["Any", "Trail", "Medal"]);
		expect(categories).toHaveLength(inventoryCategories(false).length);
		expect(counts).toMatchObject({ Any: 5, Badge: 0, Medal: 2, Trail: 3 });
	});

	test("site looks come first, and a kind of them counts once", () => {
		const types = [
			...facets.types,
			{ count: 4, value: "Site Look" },
			{ count: 4, value: "Site Look.hat" },
		];
		const { categories, counts } = countedCategories(
			inventoryCategories(
				true,
				types.map(({ value }) => value)
			),
			{ ...facets, types }
		);
		expect(categories.slice(0, 3)).toEqual(["Any", "Site Look", "Trail"]);
		expect(categories).not.toContain("Site Look.hat");
		expect(counts).toMatchObject({ Any: 9, "Site Look": 4 });
	});

	test("your own present is under its type too, and counts once", () => {
		const types = [...facets.types, { count: 3, value: "Present" }];
		const { counts } = countedCategories(inventoryCategories(true), {
			...facets,
			types,
			// Two of the three; the third is from someone else.
			wrapped: 2,
		});
		expect(counts).toMatchObject({ Any: 6, Present: 3 });
	});

	test("nothing moves while the counts are loading", () => {
		const all = inventoryCategories(true);
		expect(countedCategories(all, undefined)).toEqual({ categories: all });
	});
});

import { describe, expect, test } from "bun:test";

import {
	SHOP_CATEGORY_GROUPS,
	SHOP_ITEM_CATEGORIES,
	SHOWN_SHOP_CATEGORY_GROUPS,
	SHOWN_SHOP_ITEM_CATEGORIES,
} from "./shop-categories";

/** Rows on the first page of an in-game menu. */
const MENU_ROWS = 7;
/** titan-store/categories.sp keeps a label in CATEGORY_LEN (48) bytes. */
const LABEL_MAX = 47;

describe("the shop's category groups (#1972)", () => {
	test("every category is in exactly one group", () => {
		const grouped: string[] = SHOP_CATEGORY_GROUPS.flatMap(({ categories }) => [
			...categories,
		]);
		expect(grouped.toSorted()).toEqual([...SHOP_ITEM_CATEGORIES].toSorted());
	});

	test("players see every shown category and no hidden one", () => {
		const shown: string[] = SHOWN_SHOP_CATEGORY_GROUPS.flatMap(
			({ categories }) => [...categories]
		);
		expect(shown.toSorted()).toEqual(
			[...SHOWN_SHOP_ITEM_CATEGORIES].toSorted()
		);
	});

	test("the first page in game shows every group", () => {
		expect(SHOP_CATEGORY_GROUPS.length).toBeLessThanOrEqual(MENU_ROWS);
		const labels = SHOP_CATEGORY_GROUPS.map(({ label }) => label);
		expect(new Set(labels).size).toBe(labels.length);
		for (const label of labels) {
			expect(label.length).toBeGreaterThan(0);
			expect(label.length).toBeLessThanOrEqual(LABEL_MAX);
		}
	});
});

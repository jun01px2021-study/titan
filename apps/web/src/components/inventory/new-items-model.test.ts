/// <reference types="bun" />
// The "new" marks of the inventory (#226) after a click, before a refetch.
import { describe, expect, test } from "bun:test";

import { seenCount, seenPages } from "./new-items-model";
import type { InventoryPage } from "./types";

const page = (...rows: { id: string; unseen?: boolean }[]) =>
	({ items: rows }) as unknown as InventoryPage;
const marks = (data: { pages: InventoryPage[] } | undefined) =>
	data?.pages.map((p) => p.items.map((row) => row.unseen === true));

describe("new item marks", () => {
	const data = {
		pageParams: [1, 2],
		pages: [
			page({ id: "a", unseen: true }, { id: "b" }),
			page({ id: "c", unseen: true }),
		],
	};

	test("one item loses its mark", () => {
		expect(marks(seenPages(data, "a"))).toEqual([[false, false], [true]]);
		// The cached data itself stays as it was.
		expect(marks(data)).toEqual([[true, false], [true]]);
	});

	test("all lose their mark", () => {
		expect(marks(seenPages(data, null))).toEqual([[false, false], [false]]);
	});

	test("a query without data stays empty", () => {
		expect(seenPages(undefined, null)).toBeUndefined();
	});

	test("the count never goes below zero", () => {
		expect(seenCount(3, 1)).toBe(2);
		expect(seenCount(1, 4)).toBe(0);
		expect(seenCount(undefined, 1)).toBe(0);
	});
});

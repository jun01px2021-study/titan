import { describe, expect, test } from "bun:test";

import { isLongRead, PAGE_READ_LIMIT_MS, READ_LIMIT_MS } from "./read-limits";

describe("read limits", () => {
	test("the API answers before the website gives up", () => {
		expect(READ_LIMIT_MS).toBeLessThan(PAGE_READ_LIMIT_MS);
	});

	test("only sitemap listings and files may take long", () => {
		expect(isLongRead("/api/seo/sitemap")).toBe(true);
		expect(isLongRead("/api/seo/sitemap/items?page=2")).toBe(true);
		expect(isLongRead("/api/commerce/ledger/csv?kind=trades")).toBe(true);
		expect(isLongRead("/api/market/listings?sort=/csv")).toBe(false);
		expect(isLongRead("/api/servers")).toBe(false);
	});
});

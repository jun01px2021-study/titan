/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

import { parseShopFilters, shopFiltersQuery } from "./shop-filters";
import { shopLink } from "./shop-link";

const source = readFileSync(
	new URL("./shop-address.ts", import.meta.url),
	"utf8"
);

describe("shop filters in the URL", () => {
	test("a filter change rewrites the URL without re-running the server page", () => {
		// Perf review 11: router.replace re-rendered /shop on the server (one
		// more catalogue fetch) while the client query fetched the same page.
		expect(source).toContain("window.history.replaceState(");
		expect(source).not.toContain("router.replace(");
		expect(source).not.toContain("useRouter");
	});

	test("Next hears of the new address, so the choice is remembered (#1623)", () => {
		// Only the mark of an open item is ever written, not Next's own state.
		expect(source).toContain("marked ? { [MARK]: now.own } : null");
		expect(source).not.toContain("...window.history.state");
	});

	test("the address a view writes opens that same view (#1424)", () => {
		const params = { order: "3", q: "Sandvich" };
		const written = new URLSearchParams(
			shopFiltersQuery(parseShopFilters(params))
		);
		expect(shopLink(Object.fromEntries(written))).toBe(shopLink(params));
		expect(shopLink({ q: "Sandvich" })).not.toBe(shopLink({}));
		expect(shopLink({ item: "42" })).not.toBe(shopLink({}));
	});
});

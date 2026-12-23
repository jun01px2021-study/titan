/// <reference types="bun" />
// The catalog's filters in the address (#1078), with the availability filter
// of #1622.
import { describe, expect, test } from "bun:test";

import {
	activeFilters,
	catalogApiQuery,
	catalogListHref,
	DEFAULT_LIST_STATE,
	parseCatalogState,
} from "./url-state";

describe("the availability filter", () => {
	test("is read from the address and written back", () => {
		const state = parseCatalogState({ source: "supply", status: "gone" });
		expect(state).toEqual({
			...DEFAULT_LIST_STATE,
			source: "supply",
			status: "gone",
		});
		expect(catalogListHref(state)).toBe("/items?source=supply&status=gone");
		expect(activeFilters(state)).toBe(2);
		expect(catalogApiQuery(state)).toMatchObject({
			source: "supply",
			status: "gone",
		});
	});

	test("an unknown value means any", () => {
		expect(parseCatalogState({ status: "unknown" })).toEqual(
			DEFAULT_LIST_STATE
		);
	});

	test("an old link to the retired items still finds them", () => {
		expect(parseCatalogState({ source: "retired" })).toEqual({
			...DEFAULT_LIST_STATE,
			status: "gone",
		});
	});
});

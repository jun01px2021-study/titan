/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import { POST_SORT_OPTIONS, postSortOf } from "./post-filters";

describe("staff blog filters", () => {
	test("an unknown order in the address falls back to newest first", () => {
		expect(postSortOf("")).toBe("newest");
		expect(postSortOf("views")).toBe("views");
		expect(postSortOf("version")).toBe("newest");
		expect(postSortOf("random")).toBe("newest");
	});

	test("the orders have plain labels", () => {
		expect(POST_SORT_OPTIONS.map(({ label }) => label)).toEqual([
			"Newest first",
			"Oldest first",
			"Title A to Z",
			"Most viewed",
		]);
	});
});

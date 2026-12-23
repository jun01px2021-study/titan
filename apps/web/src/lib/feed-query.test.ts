import { describe, expect, test } from "bun:test";

import { queryParams, withQuery } from "./feed-query";

describe("the query of the feed's pages", () => {
	test("a page that sends you on hands the filter over", () => {
		expect(withQuery("/", { hide: "casino,lfg", rarity: "epic" })).toBe(
			"/?hide=casino%2Clfg&rarity=epic"
		);
		expect(withQuery("/activity", {})).toBe("/activity");
		expect(withQuery("/", { hide: undefined })).toBe("/");
	});

	test("a name given twice counts once", () => {
		expect(queryParams({ hide: ["casino", "items"] }).get("hide")).toBe(
			"casino"
		);
	});
});

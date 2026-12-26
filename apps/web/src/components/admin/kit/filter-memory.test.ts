import { describe, expect, test } from "bun:test";

import { memoryOf, pageNumber } from "./filter-memory";

describe("memoryOf", () => {
	test("keeps the sort and filters, not the search, person, tab or page", () => {
		const { choices, linkedBy } = memoryOf("/admin/forum", {
			author: "",
			page: "1",
			q: "",
			sort: "newest",
			state: "",
			tab: "threads",
		});
		expect(choices).toEqual({ sort: "newest", state: "" });
		expect(linkedBy).toEqual(["author", "q"]);
	});

	test("keeps the filter of one of several lists, not its search or page", () => {
		const { choices, linkedBy } = memoryOf("/admin/commerce", {
			"voucher-page": "1",
			"voucher-q": "",
			"voucher-show": "all",
		});
		expect(choices).toEqual({ "voucher-show": "all" });
		expect(linkedBy).toEqual(["voucher-page", "voucher-q"]);
	});

	test("one name for every record's page, one per list on a page", () => {
		const list = { q: "", sort: "" };
		const one = memoryOf("/staff/76561198000000001", list).name;
		expect(one).toBe("staff-id-sort");
		expect(memoryOf("/staff/76561198000000002", list).name).toBe(one);
		expect(memoryOf("/admin/metal", { msort: "" }).name).not.toBe(
			memoryOf("/admin/metal", list).name
		);
	});
});

test("pageNumber reads a page and falls back to the first", () => {
	expect(pageNumber("3")).toBe(3);
	for (const text of ["", "0", "-2", "1.5", "two"]) {
		expect(pageNumber(text)).toBe(1);
	}
});

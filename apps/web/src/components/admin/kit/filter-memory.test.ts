import { describe, expect, test } from "bun:test";

import { memoryOf } from "./filter-memory";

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

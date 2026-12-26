import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { SearchStatus, searchStatus } from "./search-status";

describe("searchStatus", () => {
	test("says how many there are, or that nothing matches", () => {
		expect(searchStatus(0)).toBe("Nothing matches.");
		expect(searchStatus(1)).toBe("1 result.");
		expect(searchStatus(12)).toBe("12 results.");
	});

	test("says when the server did not answer", () => {
		expect(searchStatus(2, true)).toContain("not answering");
	});
});

describe("SearchStatus", () => {
	const groups = [{ items: [1, 2] }, { items: [3] }];

	test("counts the rows of all groups and those found elsewhere", () => {
		expect(
			renderToStaticMarkup(
				<SearchStatus groups={groups} more={2} searching={false} typed />
			)
		).toContain(">5 results.<");
	});

	test("gives no number before everything has answered", () => {
		expect(
			renderToStaticMarkup(
				<SearchStatus groups={groups} more={null} searching={false} typed />
			)
		).toContain("Searching…");
	});

	test("is there, and empty, before anything is typed", () => {
		expect(
			renderToStaticMarkup(
				<SearchStatus groups={[]} searching={false} typed={false} />
			)
		).toBe('<p class="sr-only" role="status"></p>');
	});
});

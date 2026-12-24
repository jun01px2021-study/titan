import { expect, test } from "bun:test";

import { readSort, sortText } from "./use-table-sort";

test("a table's order survives being written down", () => {
	for (const sort of [
		{ desc: true, id: "score" },
		{ desc: false, id: "s-all" },
		null,
	]) {
		expect(readSort(sortText(sort))).toEqual(sort);
	}
	expect(sortText({ id: "rank" })).toBe("rank");
});

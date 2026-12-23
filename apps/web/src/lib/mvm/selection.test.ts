import { describe, expect, test } from "bun:test";

import { NO_SELECTION, rangeTo, selectionOf, toggled } from "./selection";

const ORDER = ["a", "b", "c", "d", "e"];
const ids = ({ ids: set }: { ids: ReadonlySet<string> }) => [...set].sort();

describe("selection", () => {
	test("adds one and takes it away again", () => {
		const one = toggled(NO_SELECTION, "b");
		expect(ids(toggled(one, "d"))).toEqual(["b", "d"]);
		expect(ids(toggled(one, "b"))).toEqual([]);
	});

	test("a range runs from the last one picked, both ways", () => {
		const from = toggled(NO_SELECTION, "c");
		expect(ids(rangeTo(from, "e", ORDER))).toEqual(["c", "d", "e"]);
		const back = rangeTo(rangeTo(from, "e", ORDER), "a", ORDER);
		expect(ids(back)).toEqual(["a", "b", "c"]);
	});

	test("a range can come on top of the others", () => {
		const two = toggled(toggled(NO_SELECTION, "a"), "c");
		expect(ids(rangeTo(two, "d", ORDER))).toEqual(["c", "d"]);
		expect(ids(rangeTo(two, "d", ORDER, true))).toEqual(["a", "c", "d"]);
	});

	test("a range from a squad that is gone is just the one", () => {
		expect(ids(rangeTo(selectionOf(["gone"]), "b", ORDER))).toEqual(["b"]);
		expect(rangeTo(NO_SELECTION, "b", ORDER).anchor).toBe("b");
	});
});

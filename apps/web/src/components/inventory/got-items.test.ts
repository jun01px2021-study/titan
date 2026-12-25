import { describe, expect, test } from "bun:test";
import type { Route } from "next";

import { gotHref } from "./got-items";

const chest = { itemId: "chest" };
const hat = { itemId: "hat" };

describe("where what just arrived is shown (#2030)", () => {
	test("one kind of item opens the inventory at that item", () => {
		expect(gotHref([chest])).toBe("/inventory?item=chest" as Route);
		expect(gotHref([chest, chest])).toBe("/inventory?item=chest" as Route);
	});

	test("different items open it at everything new", () => {
		expect(gotHref([chest, hat])).toBe("/inventory?new=1" as Route);
	});
});

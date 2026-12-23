/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import { kindAmount, pickSize } from "./open-chests";

describe("what to open", () => {
	test("a pick is as big as its ids or its count", () => {
		expect(pickSize({ ids: ["a", "b"] })).toBe(2);
		expect(pickSize({ count: 7000, itemId: "chest-kind" })).toBe(7000);
	});

	test("the amount of one kind: blank opens one, never more than owned", () => {
		const kind = { count: 12 };
		expect(kindAmount("", kind)).toBe(1);
		expect(kindAmount("12", kind)).toBe(12);
		expect(kindAmount(" 5 ", kind)).toBe(5);
		expect(kindAmount("13", kind)).toBe("You only have 12 of this chest.");
		expect(kindAmount("0", kind)).toBe("Enter a whole number greater than 0.");
		expect(kindAmount("2.5", kind)).toBe(
			"Enter a whole number greater than 0."
		);
	});
});

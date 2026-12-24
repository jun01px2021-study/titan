/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { coversText, discountText } from "./voucher-text";

test("the discount is a percentage or an amount", () => {
	expect(discountText({ kind: "percent", value: 15 })).toBe("15% off");
	expect(discountText({ kind: "fixed", value: 500 })).toBe("$5.00 off");
});

describe("coversText", () => {
	const items = (...names: string[]) => names.map((name) => ({ name }));

	test("no items is the whole shop", () => {
		expect(coversText([])).toBe("Every item in the shop");
	});

	test("a few are named, the rest are counted", () => {
		expect(coversText(items("A", "B"))).toBe("Only A, B");
		expect(coversText(items("A", "B", "C", "D", "E"))).toBe(
			"Only A, B, C and 2 more"
		);
	});
});

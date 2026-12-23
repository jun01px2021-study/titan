import { expect, test } from "bun:test";

import { refinedInKeys, refinedText } from "./key-price";

test("a key's price is cut to two decimals, as traders write metal", () => {
	expect(refinedText(569)).toBe("63.22 ref");
	expect(refinedText(568.5)).toBe("63.16 ref");
	expect(refinedText(567)).toBe("63 ref");
});

test("one refined metal is a small part of a key", () => {
	expect(refinedInKeys(569)).toBe("0.0158 keys");
});

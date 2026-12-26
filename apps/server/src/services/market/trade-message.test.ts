import { describe, expect, test } from "bun:test";

import { offerMessage } from "./trade-message";

describe("the message of a trade offer", () => {
	test("an offer from the old site shows its line breaks", () => {
		const read = (message: string) => offerMessage({ legacyId: 124, message });
		expect(read("Take the camp\\n")).toBe("Take the camp");
		expect(read("Hello \\r\\n\\r\\nany hats?")).toBe("Hello \n\nany hats?");
	});

	test("a new offer keeps what the player typed", () => {
		expect(offerMessage({ message: "C:\\new" })).toBe("C:\\new");
		expect(offerMessage({ legacyId: null })).toBe("");
	});
});

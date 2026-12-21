// StoreItem.description is stored with LF line breaks once (#1257): the
// model setter normalises every create and set, whichever path writes it.
import { describe, expect, test } from "bun:test";

import { StoreItemModel } from "./items";

const THREE_LINES = "Line one\nLine two\nLine three";

describe("StoreItem description line breaks (#1257)", () => {
	test("a 3-line LF description is kept as it is", () => {
		const doc = new StoreItemModel({ description: THREE_LINES, name: "Test" });
		expect(doc.description).toBe(THREE_LINES);
	});

	test("CRLF on create is stored as LF", () => {
		const doc = new StoreItemModel({
			description: "Line one\r\nLine two\r\nLine three",
			name: "Test",
		});
		expect(doc.description).toBe(THREE_LINES);
	});

	test("escaped \\n and runs of breaks are stored once, at most 2 in a row", () => {
		const doc = new StoreItemModel({ name: "Test" });
		doc.set("description", "Line one\\nLine two\r\n\r\n\r\nEnd");
		expect(doc.description).toBe("Line one\nLine two\n\nEnd");
	});
});

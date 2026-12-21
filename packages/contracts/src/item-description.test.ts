import { describe, expect, test } from "bun:test";

import {
	decodeItemDescription,
	normalizeItemDescription,
} from "./item-description";

const THREE_LINES = "Line one\nLine two\nLine three";

describe("item description line breaks (#1257)", () => {
	test("a 3-line LF description is stored as it is", () => {
		expect(normalizeItemDescription(THREE_LINES)).toBe(THREE_LINES);
	});

	test("CRLF and lone CR become LF", () => {
		expect(normalizeItemDescription("Line one\r\nLine two\r\nLine three")).toBe(
			THREE_LINES
		);
		expect(normalizeItemDescription("Line one\rLine two\rLine three")).toBe(
			THREE_LINES
		);
	});

	test("escaped \\n text becomes one real line break, not a double escape", () => {
		const escaped = String.raw`Line one\nLine two\r\nLine three`;
		const out = normalizeItemDescription(escaped);
		expect(out).toBe(THREE_LINES);
		expect(out).not.toContain("\\");
	});

	test("at most 2 line breaks in a row, no spaces before a break, trimmed", () => {
		expect(
			normalizeItemDescription("\r\n  Line one  \r\n\r\n\r\n\r\nLine two\n\n")
		).toBe("Line one\n\nLine two");
		expect(normalizeItemDescription("a\n\nb")).toBe("a\n\nb");
	});

	test("normalising twice changes nothing", () => {
		const once = normalizeItemDescription("a\r\n\r\n\r\nb\\nc ");
		expect(normalizeItemDescription(once)).toBe(once);
	});

	test("decode reads legacy rows: escaped breaks, quotes and raw CRLF", () => {
		expect(decodeItemDescription(String.raw`It\'s \"new\"\r\nLine two`)).toBe(
			`It's "new"\nLine two`
		);
		expect(decodeItemDescription("Line one\r\nLine two\r\nLine three")).toBe(
			THREE_LINES
		);
		expect(decodeItemDescription(null)).toBe("");
	});
});

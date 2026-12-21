// The staff item editor's request bodies keep a multi-line description
// (#1257): line breaks pass, CRLF is stored as LF, and the limit counts the
// stored text, not the CRLF the browser sent.
import { describe, expect, test } from "bun:test";

import { STAFF_ITEM_FIELD_BY_KEY } from "@hype/contracts/staff-item-registry";

import { createSchema, updateSchema } from "./staff-items-schemas";

const THREE_LINES = "Line one\nLine two\nLine three";
const MAX = STAFF_ITEM_FIELD_BY_KEY.description.max;

/** The registry builds the fields at run time, so the parsed type does not name them. */
const descriptionOf = (body: unknown): unknown =>
	(body as { description?: unknown }).description;

describe("staff item description in the editor body (#1257)", () => {
	test("a 3-line LF description passes unchanged", () => {
		const body = updateSchema.parse({ description: THREE_LINES });
		expect(descriptionOf(body)).toBe(THREE_LINES);
	});

	test("a CRLF description is saved with LF", () => {
		const body = createSchema.parse({
			description: "Line one\r\nLine two\r\nLine three",
			name: "Test",
		});
		expect(descriptionOf(body)).toBe(THREE_LINES);
	});

	test("escaped \\n text is saved as a real line break, not doubled", () => {
		const body = updateSchema.parse({
			description: String.raw`Line one\nLine two\nLine three`,
		});
		expect(descriptionOf(body)).toBe(THREE_LINES);
	});

	test("the limit counts LF line breaks, so CRLF does not cut the text", () => {
		const line = "x".repeat(99);
		const lf = Array.from({ length: MAX / 100 }, () => line).join("\n");
		expect(lf.length).toBeLessThanOrEqual(MAX);
		const crlf = lf.replaceAll("\n", "\r\n");
		expect(crlf.length).toBeGreaterThan(MAX);
		expect(descriptionOf(updateSchema.parse({ description: crlf }))).toBe(lf);
		expect(
			updateSchema.safeParse({ description: "x".repeat(MAX + 1) }).success
		).toBe(false);
	});
});

import { describe, expect, test } from "bun:test";

import {
	CLOSE_STAT_KEYS,
	CLOSE_STAT_LABELS,
	closeAnswerFields,
	SOLD_VIA,
	SOLD_VIA_LABELS,
	SOLD_VIA_TEXT_MAX,
} from "./trade-close";
import { closeAnswerSchema } from "./trade-close-schema";

describe("closeAnswerFields", () => {
	test("no answer stores nothing", () => {
		expect(closeAnswerFields({})).toEqual({});
		expect(closeAnswerFields({ soldViaText: "a forum" })).toEqual({});
	});

	test("text is kept only with other", () => {
		expect(
			closeAnswerFields({ soldVia: "scrap_tf", soldViaText: "x" })
		).toEqual({ soldVia: "scrap_tf" });
		expect(
			closeAnswerFields({ soldVia: "other", soldViaText: "  a friend " })
		).toEqual({ soldVia: "other", soldViaText: "a friend" });
		expect(closeAnswerFields({ soldVia: "other", soldViaText: " " })).toEqual(
			{ soldVia: "other" }
		);
	});
});

describe("closeAnswerSchema", () => {
	test("an empty body is a skip", () => {
		expect(closeAnswerSchema.parse({})).toEqual({});
	});

	test("every answer parses and unknown ones are refused", () => {
		for (const soldVia of SOLD_VIA) {
			expect(closeAnswerSchema.parse({ soldVia })).toEqual({ soldVia });
		}
		expect(closeAnswerSchema.safeParse({ soldVia: "ebay" }).success).toBe(
			false
		);
	});

	test("other text is one short plain line", () => {
		const parse = (soldViaText: string) =>
			closeAnswerSchema.safeParse({ soldVia: "other", soldViaText }).success;
		expect(parse("a trading discord")).toBe(true);
		expect(parse("x".repeat(SOLD_VIA_TEXT_MAX + 1))).toBe(false);
		expect(parse("<b>shop</b>")).toBe(false);
		expect(parse("two\nlines")).toBe(false);
	});
});

describe("labels", () => {
	test("every answer and stat column has a label", () => {
		expect(Object.keys(SOLD_VIA_LABELS).sort()).toEqual([...SOLD_VIA].sort());
		for (const key of CLOSE_STAT_KEYS) {
			expect(CLOSE_STAT_LABELS[key]).toBeTruthy();
		}
	});
});

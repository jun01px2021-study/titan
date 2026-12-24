import { describe, expect, test } from "bun:test";

import { DAILY_QUOTE_LIMITS, dailyQuoteInputSchema } from "./daily-quotes";

const quote = (patch: { speaker?: string; text?: string }) =>
	dailyQuoteInputSchema.safeParse({
		enabled: true,
		speaker: "Medic",
		text: "The sound of progress, my friend.",
		...patch,
	});

describe("daily quote input", () => {
	test("takes a plain line and trims it", () => {
		expect(quote({ text: "  I am bulletproof!  " }).data?.text).toBe(
			"I am bulletproof!"
		);
	});

	test("counts bytes, as the TF2 menu does", () => {
		const { speaker, text } = DAILY_QUOTE_LIMITS;
		expect(quote({ text: "a".repeat(text) }).success).toBe(true);
		expect(quote({ text: "a".repeat(text + 1) }).success).toBe(false);
		expect(quote({ text: "é".repeat(text) }).success).toBe(false);
		expect(quote({ speaker: "a".repeat(speaker + 1) }).success).toBe(false);
	});

	test("refuses empty texts, line breaks, hidden characters and colours", () => {
		for (const text of [
			"  ",
			"one\ntwo",
			"one\\ntwo",
			"\u0007FFD700gold",
			"zero\u200bwidth",
			"{red}text",
			"#FFD700text",
		]) {
			expect(quote({ text }).success).toBe(false);
		}
	});
});

/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import { cardFonts, signFonts } from "./fonts";
import { drawableName, drawableText, fontCoverage } from "./glyphs";

const { covered, fonts } = await cardFonts();

describe("fontCoverage", () => {
	test("reads the Latin letters, digits and punctuation of each card font", () => {
		for (const font of fonts) {
			const set = fontCoverage(font.data);
			for (const char of "AZaz09#,.·…'") {
				expect(set.has(char.codePointAt(0) ?? 0)).toBe(true);
			}
		}
	});

	test("does not claim CJK, Cyrillic or emoji", () => {
		for (const char of ["日", "Ж", "🔥"]) {
			expect(covered.has(char.codePointAt(0) ?? 0)).toBe(false);
		}
	});
});

describe("drawableText", () => {
	test("keeps Latin text, accents included", () => {
		expect(drawableText("Über Pyro #8,482,087", covered)).toBe(
			"Über Pyro #8,482,087"
		);
	});

	test("drops emoji and other scripts and collapses the gaps", () => {
		expect(drawableText("🔥 Taxi 日本 Driver 🔥", covered)).toBe("Taxi Driver");
	});

	test("turns fullwidth letters into plain ones", () => {
		expect(drawableText("Ｓｈｅｒｍａｎ", covered)).toBe("Sherman");
	});

	test("turns tabs and newlines into spaces and drops control characters", () => {
		expect(drawableText("a\tb\n\u0007c", covered)).toBe("a b c");
	});

	test("is empty when nothing is drawable", () => {
		expect(drawableText("日本 🔥", covered)).toBe("");
	});
});

describe("drawableName", () => {
	test("keeps the signs that the sign fonts draw", async () => {
		const signs = await signFonts();
		const name = "✶✶ Pyro [∞] ★ ♡ ✓ ⚀";
		expect(drawableName(name, [covered, signs.covered])).toBe(name);
	});

	test("leaves out a sign that no font draws", async () => {
		const signs = await signFonts();
		expect(drawableName("▁▂▃ Pyro", [covered, signs.covered])).toBe("Pyro");
	});

	test("keeps other scripts and emoji, which next/og draws itself", () => {
		const name = "生まれた 갓 САНЕК 🔥 ❤️";
		expect(drawableName(name, [covered])).toBe(name);
	});
});

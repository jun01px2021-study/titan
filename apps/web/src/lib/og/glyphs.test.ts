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
	const drawn = async (name: string) =>
		drawableName(name, [covered, (await signFonts()).covered]);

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

	test("leaves out letters of a script next/og has no font for", async () => {
		expect(await drawn("꧁༒ Pyro ༒꧂")).toBe("Pyro");
		expect(await drawn("ᎠᎡ ᐅ ქართ Pyro")).toBe("Pyro");
	});

	test("leaves out private, control and invisible characters", async () => {
		expect(await drawn("a\uE000b\u{F0000}c")).toBe("abc");
		expect(await drawn("a\u0007b\u200B\u115Fc")).toBe("abc");
	});

	test("takes the marks stacked on a letter off, but keeps its accent", async () => {
		expect(await drawn("G\u0365a\u0363m\u036B s\u0336t\u0336")).toBe("Gam st");
		expect(await drawn("E\u0301cole \u0438\u0306")).toBe("École й");
	});

	test("turns styled letters and numbers into plain ones", async () => {
		expect(await drawn("𝕻𝖞𝖗𝖔 Ⅳ ₃")).toBe("Pyro IV 3");
		// This one has no plain form, and no font draws it.
		expect(await drawn("Pyro \u2187")).toBe("Pyro");
	});

	test("keeps the marks of the scripts next/og has a font for", async () => {
		const name = "नमस्ते สวัสดี বাংলা தமிழ் ぱ ｶﾞ";
		expect(await drawn(name)).toBe(name);
	});

	test("keeps emoji whole", async () => {
		const name = "👨‍👩‍👧 🏴󠁧󠁢󠁥󠁮󠁧󠁿 1️⃣ ❤️‍🔥 👍🏽 🇵🇱";
		expect(await drawn(name)).toBe(name);
	});

	test("leaves out an emoji sign or a key with nothing to join", async () => {
		expect(await drawn("★\uFE0F a\uFE0F 1\uFE0F b\u20E3")).toBe("★ a 1 b");
	});

	test("draws the small ring in a face as a degree sign", async () => {
		expect(await drawn("(\uFF9FД\uFF9F) ☞\uFF9F")).toBe("(°Д°) ☞°");
	});

	test("is empty when nothing is drawable", async () => {
		expect(await drawn("꧁꧂ \uE000")).toBe("");
	});
});

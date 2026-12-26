import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// Each face of the site is in two files (app/fonts/README.md): the letters of
// English text, on every page, and the rest, only where a page shows one.
const SRC = join(import.meta.dir, "..");
const fonts = readFileSync(join(SRC, "app/fonts.ts"), "utf8");
const sheet = readFileSync(join(SRC, "site-fonts.css"), "utf8");

const UNICODE_RANGE = /"(U\+[^"]+)"/g;
const FIRST_LETTER = 0x20;
const LAST_LETTER = 0x7e;
const ENGLISH = [
	...Array.from({ length: LAST_LETTER - FIRST_LETTER + 1 }, (_, i) =>
		String.fromCodePoint(FIRST_LETTER + i)
	),
	..."\u00a0·×–—‘’“”•…€",
];
const REST = [..."éÉñüßøÇ¡¿£°™−"];

/** The `unicode-range` lists of fonts.ts, as pairs of first and last. */
const ranges = [...fonts.matchAll(UNICODE_RANGE)].map(([, list = ""]) =>
	list.split(", ").map((part) => {
		const [first = "", last = first] = part.slice(2).split("-");
		return [Number.parseInt(first, 16), Number.parseInt(last, 16)] as const;
	})
);
const holds = (range: (typeof ranges)[number], letter: string) => {
	const code = letter.codePointAt(0) ?? 0;
	return range.some(([first, last]) => code >= first && code <= last);
};

describe("the two files of a face", () => {
	test("English text never fetches the second one, an accent does", () => {
		expect(ranges).toHaveLength(2);
		for (const range of ranges) {
			expect(ENGLISH.filter((letter) => holds(range, letter))).toEqual([]);
			expect(REST.filter((letter) => !holds(range, letter))).toEqual([]);
		}
	});

	test("the file with the space comes first, the system's font last", () => {
		for (const face of ["hanken", "mona-sans"]) {
			const stack = sheet.split(`\t--font-${face}:`)[1]?.split(";")[0] ?? "";
			const places = [
				`var(--font-${face}-core)`,
				`var(--font-${face}-rest)`,
				"ui-sans-serif",
			].map((name) => stack.indexOf(name));
			expect(places).not.toContain(-1);
			expect(places).toEqual([...places].sort((a, b) => a - b));
		}
	});
});

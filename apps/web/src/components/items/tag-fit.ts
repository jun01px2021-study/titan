/**
 * Fits a name onto the drawn name tag (generated-art.tsx): one line, or two
 * when the name has words and two lines print larger, at the biggest font
 * that keeps every line on the tag face. Below the smallest readable size a
 * line is cut with "…" (#1305: "SLAAAAAAAAAAAAAAAA" ran off the tag). The art
 * is an SVG drawn on the server too, so widths are estimated per character
 * for the tag's face (Mona Sans ExtraBold at 88% width), slightly generous so
 * an estimate errs towards a smaller font, never past the edge.
 */

/** Font sizes in the art's 128 unit frame. */
export const TAG_FONT = { max: 20, maxTwoLines: 15, min: 6.5 } as const;

const NARROW = new Set([..."iljI!|.,:;'`\u00a0"]);
const SEMI_NARROW = new Set([...'frt()[]{}-/\\"*']);
const WIDE = new Set([..."mwMW@%&"]);
const ELLIPSIS = "…";
const SPACES = /\s+/g;
const ROUNDING = 1e-6;

/** About how wide one character is, in em. */
export function charEm(char: string): number {
	if (char === " ") {
		return 0.28;
	}
	if (NARROW.has(char)) {
		return 0.32;
	}
	if (SEMI_NARROW.has(char)) {
		return 0.44;
	}
	if (WIDE.has(char)) {
		return 0.9;
	}
	if (char === ELLIPSIS) {
		return 0.8;
	}
	// Hangul, CJK, kana, emoji and other symbols (U+1100 up) are about a
	// full em.
	if (char >= "\u1100") {
		return 1.05;
	}
	if (char >= "A" && char <= "Z") {
		return 0.7;
	}
	return 0.6;
}

/** About how wide a line is, in em. */
export function textEm(text: string): number {
	let em = 0;
	for (const char of text) {
		em += charEm(char);
	}
	return em;
}

/** The two-line split whose longer line is shortest, or null for one word. */
function twoLines(text: string): [string, string] | null {
	const words = text.split(" ");
	if (words.length < 2) {
		return null;
	}
	let best: [string, string] | null = null;
	let bestEm = Number.POSITIVE_INFINITY;
	for (let i = 1; i < words.length; i += 1) {
		const pair: [string, string] = [
			words.slice(0, i).join(" "),
			words.slice(i).join(" "),
		];
		const em = Math.max(textEm(pair[0]), textEm(pair[1]));
		if (em < bestEm) {
			best = pair;
			bestEm = em;
		}
	}
	return best;
}

/** The biggest size, up to `cap`, at which every line fits `width`. */
function sizeFor(lines: string[], width: number, cap: number): number {
	const longest = Math.max(...lines.map(textEm), 0.01);
	return Math.min(cap, width / longest);
}

/** The line, cut with "…" when it is wider than `maxEm`. */
export function ellipsize(line: string, maxEm: number): string {
	// A line sized to fill the width exactly can come out a hair wider in
	// floating point: "Umamusume" was cut although it fits (#1534).
	if (textEm(line) <= maxEm + ROUNDING) {
		return line;
	}
	const chars = Array.from(line);
	while (chars.length > 0) {
		chars.pop();
		const cut = `${chars.join("").trimEnd()}${ELLIPSIS}`;
		if (textEm(cut) <= maxEm) {
			return cut;
		}
	}
	return ELLIPSIS;
}

export interface TagFit {
	lines: string[];
	/** Font size in the art's frame. */
	size: number;
}

/** The lines and font size that keep `text` within `width` of the tag. */
export function fitTagText(text: string, width: number): TagFit {
	const clean = text.trim().replace(SPACES, " ");
	if (!clean) {
		return { lines: [], size: TAG_FONT.max };
	}
	let lines = [clean];
	let size = sizeFor(lines, width, TAG_FONT.max);
	const split = twoLines(clean);
	if (split) {
		const twoSize = sizeFor(split, width, TAG_FONT.maxTwoLines);
		// Two lines only when they print clearly larger than one.
		if (twoSize > size * 1.15) {
			lines = split;
			size = twoSize;
		}
	}
	size = Math.max(TAG_FONT.min, size);
	return { lines: lines.map((line) => ellipsize(line, width / size)), size };
}

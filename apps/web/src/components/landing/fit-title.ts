/**
 * Keeps a large heading's words whole (#1668). A size that follows the page
 * knows nothing about the words: "Belong" was wider than its column and broke
 * into "BELON" and "G". So the widest word of the text also sets a limit: a
 * share of the heading's own column at which that word still fits.
 */

/** Letter widths of the display face (black, uppercase), in 1/100 em. */
const WIDTHS: Record<string, number> = {
	"0": 76,
	"1": 46,
	A: 85,
	E: 70,
	F: 66,
	G: 87,
	I: 32,
	J: 47,
	L: 61,
	M: 101,
	Q: 90,
	R: 79,
	T: 68,
	W: 113,
};
/** Any other letter, digit or sign: as wide as the widest of them. */
const OTHER = 87;
/** Room for the face shown while the display face still loads. */
const SPARE = 1.06;

const SPACES = /\s+/;

/** How wide the widest word of `text` is, in em of the heading's size. */
export function widestWord(text: string): number {
	const widths = text
		.toUpperCase()
		.split(SPACES)
		.map((word) =>
			[...word].reduce((sum, letter) => sum + (WIDTHS[letter] ?? OTHER), 0)
		);
	return Math.max(OTHER, ...widths) / 100;
}

/**
 * The font size of a heading in its own `@container` box: the size set on
 * that box (1em), or less where the widest word would not fit the box.
 */
export const fittedSize = (text: string): string =>
	`min(1em, ${(100 / (widestWord(text) * SPARE)).toFixed(2)}cqi)`;

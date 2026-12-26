/**
 * Which characters the card fonts can draw. The fonts are Latin subsets
 * (fonts/README.md); next/og fetches a Google font or an emoji picture at
 * render time for the rest (drawableName), and a card whose fetch failed keeps
 * only the characters the fonts map to a glyph (drawableText). Read from each
 * font's own `cmap` table (formats 4 and 12, the Unicode subtables).
 */

const TAG_CMAP = 0x63_6d_61_70; // "cmap"
const WHITESPACE = /\s+/g;
const SPACE = /\s/;
/** Signs that are not letters and not emoji: stars, arrows, maths. */
const SIGN = /[\p{S}\p{Math}]/u;
const EMOJI = /[\p{Emoji}\p{Emoji_Component}]/u;
/** Roman numerals, small digits and joined letters: they have a plain form. */
const STYLED = /[\p{Nl}\p{No}\u2071\u207F\u2090-\u209C\uFB00-\uFB06]/u;
const LATIN = /\p{scx=Latn}/u;
/** Not drawn at all, apart from the joiners that shape a word. */
const INVISIBLE = /(?![\u200C\u200D])[\p{Default_Ignorable_Code_Point}\p{Cc}]/u;
const MARK = /\p{M}/u;
/** Drawn around the character before it. */
const AROUND = /\p{Me}/u;
/** Scripts whose own marks next/og draws: it loads a Noto font for each. */
const MARKED_SCRIPT =
	/[\p{scx=Arab}\p{scx=Beng}\p{scx=Cyrl}\p{scx=Deva}\p{scx=Hebr}\p{scx=Hira}\p{scx=Kana}\p{scx=Knda}\p{scx=Mlym}\p{scx=Taml}\p{scx=Telu}\p{scx=Thai}]/u;
/** The other scripts it loads one for; Common is punctuation. */
const PLAIN_SCRIPT =
	/[\p{scx=Grek}\p{scx=Hang}\p{scx=Hani}\p{scx=Latn}\p{scx=Common}]/u;
/** Joins a character that takes none of it, and is then a box: the sign that
 * asks for an emoji, a key drawn around a digit, a Japanese voice mark. */
const LOOSE =
	/(?<![\p{scx=Hira}\p{scx=Kana}])\uFF9E|(?<!\p{Emoji})[\uFE0E\uFE0F]|(?<=[\d#*])(?:\uFE0E|\uFE0F(?!\u20E3))|(?<![\d#*]\uFE0F?)\u20E3/gu;
/** The small Japanese ring after a character that takes none, as in a face
 * made of signs: next/og asks for one font for the pair and gets none. */
const LOOSE_RING = /(?<![\p{scx=Hira}\p{scx=Kana}])\uFF9F/gu;

function findTable(view: DataView, tag: number): number | null {
	const count = view.getUint16(4);
	for (let i = 0; i < count; i += 1) {
		const record = 12 + i * 16;
		if (view.getUint32(record) === tag) {
			return view.getUint32(record + 8);
		}
	}
	return null;
}

function readFormat4(view: DataView, at: number, out: Set<number>) {
	const segments = view.getUint16(at + 6) / 2;
	const ends = at + 14;
	const starts = ends + segments * 2 + 2;
	const deltas = starts + segments * 2;
	const rangeOffsets = deltas + segments * 2;
	for (let s = 0; s < segments; s += 1) {
		const end = view.getUint16(ends + s * 2);
		const start = view.getUint16(starts + s * 2);
		const delta = view.getUint16(deltas + s * 2);
		const rangeAt = rangeOffsets + s * 2;
		const rangeOffset = view.getUint16(rangeAt);
		for (let code = start; code <= end && code !== 0xff_ff; code += 1) {
			let glyph = (code + delta) % 0x1_00_00;
			if (rangeOffset !== 0) {
				const index = view.getUint16(
					rangeAt + rangeOffset + (code - start) * 2
				);
				glyph = index === 0 ? 0 : (index + delta) % 0x1_00_00;
			}
			if (glyph !== 0) {
				out.add(code);
			}
		}
	}
}

function readFormat12(view: DataView, at: number, out: Set<number>) {
	const groups = view.getUint32(at + 12);
	for (let g = 0; g < groups; g += 1) {
		const group = at + 16 + g * 12;
		const start = view.getUint32(group);
		const end = view.getUint32(group + 4);
		const firstGlyph = view.getUint32(group + 8);
		for (let code = start; code <= end; code += 1) {
			if (firstGlyph + (code - start) !== 0) {
				out.add(code);
			}
		}
	}
}

/** The code points a TrueType/OpenType font maps to a glyph. */
export function fontCoverage(font: Uint8Array): Set<number> {
	const view = new DataView(font.buffer, font.byteOffset, font.byteLength);
	const out = new Set<number>();
	const cmap = findTable(view, TAG_CMAP);
	if (cmap === null) {
		return out;
	}
	const subtables = view.getUint16(cmap + 2);
	for (let i = 0; i < subtables; i += 1) {
		const record = cmap + 4 + i * 8;
		const platform = view.getUint16(record);
		const encoding = view.getUint16(record + 2);
		// Unicode subtables only: platform 0, or Windows BMP (1) / full (10).
		if (
			!(
				platform === 0 ||
				(platform === 3 && (encoding === 1 || encoding === 10))
			)
		) {
			continue;
		}
		const at = cmap + view.getUint32(record + 4);
		const format = view.getUint16(at);
		if (format === 4) {
			readFormat4(view, at, out);
		} else if (format === 12) {
			readFormat12(view, at, out);
		}
	}
	return out;
}

/**
 * `text` without the characters no card font draws (other scripts, emoji,
 * control characters), spaces collapsed and trimmed. "" when nothing is left.
 */
export function drawableText(
	text: string,
	covered: ReadonlySet<number>
): string {
	let out = "";
	// NFKC first: fullwidth and styled letters become the plain ones.
	for (const char of text.normalize("NFKC")) {
		const code = char.codePointAt(0) ?? 0;
		if (code >= 0x20 && covered.has(code)) {
			out += char;
		} else if (SPACE.test(char)) {
			out += " ";
		}
	}
	return out.replace(WHITESPACE, " ").trim();
}

/** What to draw for one character of a name that no font in the image has. */
function fallback(char: string, drawn: (char: string) => boolean): string {
	if (EMOJI.test(char) || SPACE.test(char)) {
		return char;
	}
	if (INVISIBLE.test(char) || AROUND.test(char)) {
		return "";
	}
	const sign = SIGN.test(char);
	if (sign || STYLED.test(char)) {
		const plain = char.normalize("NFKC");
		if (plain !== char && [...plain].every(drawn)) {
			return plain;
		}
		// A rare Roman numeral: its script has a font, which lacks it.
		if (LATIN.test(char)) {
			return "";
		}
	}
	const loads =
		MARKED_SCRIPT.test(char) || (PLAIN_SCRIPT.test(char) && !MARK.test(char));
	return loads && !sign ? char : "";
}

/**
 * A player's name, or any text of a card, without the characters that would be an empty box in the
 * picture, spaces collapsed and trimmed. next/og loads a font for a list of
 * other scripts and a picture for an emoji. It has nothing for the signs that
 * no font in `covered` draws, the scripts outside its list, private
 * characters and marks stacked on a letter (#2096, #2098). Styled letters
 * become the plain ones. "" when nothing is left.
 */
export function drawableName(
	name: string,
	covered: readonly ReadonlySet<number>[]
): string {
	const drawn = (char: string) =>
		covered.some((set) => set.has(char.codePointAt(0) ?? 0));
	let out = "";
	// NFC first: a letter and its accent become one character.
	for (const char of name.normalize("NFC")) {
		out += drawn(char) ? char : fallback(char, drawn);
	}
	return out
		.replace(LOOSE, "")
		.replace(LOOSE_RING, "°")
		.replace(WHITESPACE, " ")
		.trim();
}

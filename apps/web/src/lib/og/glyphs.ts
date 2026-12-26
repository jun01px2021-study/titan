/**
 * Which characters the card fonts can draw. The fonts are Latin subsets
 * (fonts/README.md); next/og would fetch a Google font or an emoji picture at
 * render time for anything else, so card text keeps only the characters the
 * fonts map to a glyph. Read from each font's own `cmap` table (formats 4
 * and 12, the Unicode subtables).
 */

const TAG_CMAP = 0x63_6d_61_70; // "cmap"
const WHITESPACE = /\s+/g;
const SPACE = /\s/;
/** Signs that are not letters and not emoji: stars, arrows, maths. */
const SIGN = /[\p{S}\p{Math}]/u;
const EMOJI = /\p{Emoji}/u;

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

/**
 * A player's name without the signs that no font in `covered` draws, spaces
 * collapsed and trimmed. next/og loads a font for other scripts and a picture
 * for an emoji, but for a sign it asks fonts that lack it and then draws an
 * empty box (#2096).
 */
export function drawableName(
	name: string,
	covered: readonly ReadonlySet<number>[]
): string {
	let out = "";
	for (const char of name) {
		const code = char.codePointAt(0) ?? 0;
		if (
			!SIGN.test(char) ||
			EMOJI.test(char) ||
			covered.some((set) => set.has(code))
		) {
			out += char;
		}
	}
	return out.replace(WHITESPACE, " ").trim();
}

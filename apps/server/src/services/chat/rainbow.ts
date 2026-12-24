// Rainbow chat colours (Titan+, titantf/titan#168) of a line that is written on
// the website and read in game: the TypeScript twin of
// titan-chat/rainbow-pure.sp, which explains the rules. rainbow.test.ts and
// tests/test-titan-chat-rainbow.sp check the same lines.
//
// A rainbow part stands between two marks, its plain colour code first:
//   \u000E <plain colour code> text \u000F
// `paintRainbow` turns the marked line into the line that is sent; the marks
// never leave this server.
import {
	isRainbowBlank,
	rainbowColour,
	rainbowLetters,
} from "@hype/contracts/chat-rainbow";
import { byteLength } from "@hype/contracts/name-tags";

import { CHAT_LINE_BYTES, colourCode, STYLED_LINE_BYTES } from "./mention-draw";

export const RAINBOW_OPEN = "\u000E";
export const RAINBOW_CLOSE = "\u000F";
/** Rainbow parts of one line: tag, name and message. */
const SPANS = 3;
/** Most chat lines one styled line is sent in (TITAN_CHAT_MAX_PARTS). */
const MAX_PARTS = 4;
/** Bytes of one `\x07RRGGBB`. */
const CODE_BYTES = 7;
/**
 * Bytes kept free in a line that mentions someone: the mentioned player's name
 * is drawn into it afterwards (CHAT_MENTION_ROOM in titan-chat).
 */
export const MENTION_ROOM = 48;

// biome-ignore lint/suspicious/noControlCharactersInRegex: the marks of a rainbow part
const MARK_RE = /[\u000E\u000F]/gu;
/** A mark, a colour code, or the text up to the next of them. */
const TOKEN_RE =
	// biome-ignore lint/suspicious/noControlCharactersInRegex: the colour codes of TF2 chat
	/[\u000E\u000F]|\u0007.{0,6}|\u0008.{0,8}|[\u0001-\u0006]|[^\u0001-\u0008\u000E\u000F]+/gsu;
// biome-ignore lint/suspicious/noControlCharactersInRegex: the colour codes of TF2 chat
const CODE_START_RE = /^[\u0001-\u0008]/u;

/** `text` as a rainbow part; a colour code at its start is its plain colour. */
export const rainbowPart = (text: string): string =>
	`${RAINBOW_OPEN}${text}${RAINBOW_CLOSE}`;

/** `text` without marks: a line without rainbow, or what somebody typed. */
export const withoutRainbow = (text: string): string =>
	text.replace(MARK_RE, "");

/* ------------------------------- chat lines ------------------------------- */

const SPACE = 32;

/** Bytes of the colour code that starts with `byte`, 0 for text. */
function codeBytes(byte: number): number {
	if (byte === 7) {
		return 7;
	}
	if (byte === 8) {
		return 9;
	}
	return byte >= 1 && byte <= 6 ? 1 : 0;
}

/** Bytes of the colour code or whole character at `at`. */
function stepBytes(bytes: Uint8Array, at: number): number {
	const code = codeBytes(bytes[at] ?? 0);
	if (code > 0) {
		return code;
	}
	let step = 1;
	let next = bytes[at + step] ?? 0;
	while (next >= 0x80 && next < 0xc0) {
		step += 1;
		next = bytes[at + step] ?? 0;
	}
	return step;
}

/** Where the part from `from` ends and the next one starts (Titan_NextChatPart). */
function cutAt(bytes: Uint8Array, from: number, budget: number) {
	if (bytes.length - from <= budget) {
		return { end: bytes.length, next: bytes.length };
	}
	let fit = from;
	let space = -1;
	while (fit < bytes.length) {
		const step = stepBytes(bytes, fit);
		if (fit + step - from > budget) {
			break;
		}
		if (bytes[fit] === SPACE && fit - from >= Math.floor(budget / 2)) {
			space = fit;
		}
		fit += step;
	}
	const end = space === -1 ? fit : space;
	let next = end;
	while (bytes[next] === SPACE) {
		next += 1;
	}
	return { end, next };
}

/** Does `from` to `end` hold text, and how long is the last colour code in it. */
function readPart(bytes: Uint8Array, from: number, end: number) {
	let code = 0;
	let hasText = false;
	let at = from;
	while (at < end) {
		const size = codeBytes(bytes[at] ?? 0);
		code = size || code;
		hasText ||= size === 0;
		at += stepBytes(bytes, at);
	}
	return { code, hasText };
}

/** Chat lines the game sends `line` in after `before` bytes of its own. */
export function chatPartsOf(line: string, before: number): number {
	const bytes = new TextEncoder().encode(`${"x".repeat(before)}${line}`);
	let parts = 0;
	let from = 0;
	let code = 0;
	while (from < bytes.length && parts <= MAX_PARTS) {
		// A later part repeats the colour the one before ended in.
		const { end, next } = cutAt(
			bytes,
			from,
			CHAT_LINE_BYTES - (from > 0 ? 1 + code : 0)
		);
		const part = readPart(bytes, from, end);
		code = part.code || code;
		parts += part.hasText ? 1 : 0;
		from = next;
	}
	return parts;
}

/* --------------------------------- paint ---------------------------------- */

interface Pen {
	/** The plain colour of this rainbow part, and the one in effect. */
	base: string;
	colour: string;
	/** A part has just begun: a code that follows is its plain colour. */
	fresh: boolean;
	/** Inside a rainbow part. */
	open: boolean;
	/** The text here takes the rainbow, not a colour of its own. */
	ours: boolean;
	out: string;
	/** The plain colour must be sent before the next plain letter. */
	pending: boolean;
	/** The rainbow colour in effect, -1 for none. */
	run: number;
	/** Letters met so far, for each part. */
	seen: number[];
	/** The part, -1 before the first. */
	span: number;
}

function openPart(pen: Pen) {
	pen.open = pen.span + 1 < SPANS;
	if (pen.open) {
		pen.base = pen.colour;
		pen.fresh = true;
		pen.ours = true;
		pen.run = -1;
		pen.span += 1;
	}
}

function writeCode(pen: Pen, code: string) {
	if (pen.fresh) {
		pen.base = code;
	}
	pen.colour = code;
	pen.fresh = false;
	pen.run = -1;
	// The plain colour again (after a mentioned name): the rainbow goes on.
	pen.ours = pen.open && code.toUpperCase() === pen.base.toUpperCase();
	pen.pending = pen.ours;
	if (!pen.ours) {
		pen.out += code;
	}
}

function writeLetter(
	pen: Pen,
	letter: string,
	runs: readonly number[],
	letters: readonly number[]
) {
	if (pen.open && pen.ours) {
		const seen = pen.seen[pen.span] ?? 0;
		const steps = runs[pen.span] ?? 0;
		const run = Math.floor((seen * steps) / (letters[pen.span] || 1));
		pen.seen[pen.span] = seen + 1;
		if (run !== pen.run) {
			pen.run = run;
			pen.pending = true;
			pen.out += colourCode(rainbowColour(run, steps));
		}
	} else if (pen.pending) {
		pen.pending = false;
		pen.out += pen.colour;
	}
	pen.out += letter;
}

/** The line with part `s` in `runs[s]` colours; `letters` is the count of an earlier walk. */
function walk(
	tokens: readonly string[],
	runs: readonly number[],
	letters: readonly number[]
): Pen {
	const pen: Pen = {
		base: "\u0001",
		colour: "\u0001",
		fresh: false,
		open: false,
		ours: false,
		out: "",
		pending: false,
		run: -1,
		seen: new Array<number>(SPANS).fill(0),
		span: -1,
	};
	for (const token of tokens) {
		if (token === RAINBOW_OPEN) {
			openPart(pen);
		} else if (token === RAINBOW_CLOSE) {
			pen.fresh = false;
			pen.open = false;
		} else if (CODE_START_RE.test(token)) {
			writeCode(pen, token);
		} else {
			pen.fresh = false;
			for (const letter of rainbowLetters(token)) {
				if (isRainbowBlank(letter)) {
					pen.out += letter;
				} else {
					writeLetter(pen, letter, runs, letters);
				}
			}
		}
	}
	return pen;
}

/**
 * Paint the marked parts of `line`, one colour per letter when that fits and
 * wider steps when it does not. Never more chat lines than without rainbow, and
 * the plain line when there is no room at all. `before` is the bytes the game
 * puts in front.
 */
export function paintRainbow(line: string, before: number): string {
	const plain = withoutRainbow(line);
	if (plain === line) {
		return line;
	}
	const tokens = line.match(TOKEN_RE) ?? [];
	const letters = walk(tokens, [], []).seen;
	const total = letters.reduce((sum, count) => sum + count, 0);
	const parts = chatPartsOf(plain, before);
	if (total === 0 || parts > MAX_PARTS) {
		return plain;
	}
	const room = Math.min(STYLED_LINE_BYTES, parts * CHAT_LINE_BYTES - before);
	// The most codes there can be room for; the walk says how many really fit.
	const most = Math.floor((room - byteLength(plain)) / CODE_BYTES) + 2 * SPANS;
	for (let wanted = Math.min(total, most); wanted > 0; wanted -= 1) {
		const runs = letters.map((count) =>
			Math.max(Math.floor((wanted * count) / total), Math.min(2, count))
		);
		const { out } = walk(tokens, runs, letters);
		if (
			byteLength(out) <= STYLED_LINE_BYTES &&
			chatPartsOf(out, before) <= parts
		) {
			return out;
		}
	}
	return plain;
}

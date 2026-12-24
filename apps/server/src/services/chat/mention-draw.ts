// Draws the players a game chat line mentions into the line, as titan-chat
// draws a name (titantf/titan#1568): role icons, Titan+ tag, name tags and the
// name in its paint. Pure text work; mention-look.ts reads the looks.
//
// A game chat line carries 252 bytes; a longer one is split over two lines
// (#1259, #1263). So a mention takes only the room that is left: the tags go
// first, then the icons, then the paint, and never the name.
import {
	byteLength,
	fitName,
	NAME_ROOM,
	type NameTag,
	type NameTags,
	runsOfTag,
} from "@hype/contracts/name-tags";
import { parseTitleGradient } from "@hype/contracts/title-gradient";

import { isWordChar } from "./mentions";

export interface MentionIcon {
	color: string;
	glyph: string;
}

/** How a mentioned player's name looks in game chat. */
export interface MentionLook {
	/** "Birthday" stands before the name on that day. */
	birthday?: boolean;
	/** The name's own colour: their Name Dye, else their team's, else white. */
	color: string;
	/** Role icons, in the order chat shows them. */
	icons: readonly MentionIcon[];
	name: string;
	tags: NameTags | null;
	/** The Titan+ custom tag before the name. */
	title: { color: string; text: string } | null;
}

/** A mention at its place in the message, with the look of its player. */
export interface DrawnMention {
	length: number;
	look: MentionLook;
	start: number;
}

/** Bytes of one chat line (titan-chat TITAN_CHAT_LINE_BYTES without its end). */
export const CHAT_LINE_BYTES = 252;
/** Bytes a drawn line may take in all (titan-chat CHAT_MAX_FORMATTED). */
export const STYLED_LINE_BYTES = 511;
/** Colour switches one gradient tag gets (titan-chat NAME_TAG_GRADIENT_RUNS). */
const GRADIENT_RUNS = 10;

/** What a drawn name keeps, from everything to the bare name. */
export const NAME_LEVELS = ["full", "icons", "paint", "bare"] as const;
export type NameLevel = (typeof NAME_LEVELS)[number];

const WHITE = "FFFFFF";
const HEX_RE = /^#?([0-9a-f]{6}|[0-9a-f]{8})$/iu;
// biome-ignore lint/suspicious/noControlCharactersInRegex: the colour codes of TF2 chat
const CODE_RE = /\u0007[0-9a-f]{6}|\u0008[0-9a-f]{8}|\u0001/giu;
const SPACE_RE = /\s/gu;
/** titan-chat never splits a line at a no-break space. */
const NO_BREAK_SPACE = "\u00A0";

/** The code that turns chat text to `color` (RRGGBB or RRGGBBAA, # or not). */
export const colourCode = (color: string): string => {
	const hex = (HEX_RE.exec(color)?.[1] ?? WHITE).toUpperCase();
	return `${hex.length === 8 ? "\u0008" : "\u0007"}${hex}`;
};

/** Colour of a gradient at `place` (0 to 1), "RRGGBB". */
function gradientAt(stops: readonly string[], place: number): string {
	const at = place * (stops.length - 1);
	const left = Math.min(Math.floor(at), stops.length - 1);
	const from = Number.parseInt(stops[left] ?? WHITE, 16);
	const to = Number.parseInt(stops[left + 1] ?? stops[left] ?? WHITE, 16);
	return [16, 8, 0]
		.map((shift) => {
			const a = Math.floor(from / 2 ** shift) % 256;
			const b = Math.floor(to / 2 ** shift) % 256;
			return Math.round(a + (b - a) * (at - left))
				.toString(16)
				.padStart(2, "0");
		})
		.join("")
		.toUpperCase();
}

/** A gradient tag: at most GRADIENT_RUNS colours, spread over its letters. */
function drawGradient(text: string, stops: readonly string[]): string {
	const letters = [...text];
	const count = letters.filter((c) => c.trim() !== "").length;
	const runs = Math.min(GRADIENT_RUNS, count);
	let out = "";
	let seen = 0;
	let last = -1;
	for (const letter of letters) {
		if (letter.trim() !== "") {
			const run = Math.floor((seen * runs) / count);
			if (run !== last) {
				out += colourCode(gradientAt(stops, runs > 1 ? run / (runs - 1) : 0));
				last = run;
			}
			seen += 1;
		}
		out += letter;
	}
	return out;
}

function drawTag(tag: NameTag): string {
	const stops = parseTitleGradient(tag.gradient)?.stops;
	return stops
		? drawGradient(tag.text, stops)
		: runsOfTag(tag)
				.map((run) => `${colourCode(run.color)}${run.text}`)
				.join("");
}

/** titan-chat's birthday tag (Format_Name). */
const BIRTHDAY = [
	["F5B754", "Bi"],
	["F7559A", "rt"],
	["8A7CF8", "hd"],
	["5EE3F2", "ay"],
]
	.map(([color, text]) => `${colourCode(color ?? WHITE)}${text}`)
	.join("");

/**
 * The player's name as the line shows it, all in one piece. `mark` gets the
 * name and the custom tag, each with its colour code: rainbow.ts marks them.
 */
export function drawName(
	look: MentionLook,
	level: NameLevel,
	mark: (part: "name" | "title", text: string) => string = (_part, text) => text
): string {
	const parts: string[] = [];
	if (level === "full" || level === "icons") {
		const icons = look.icons
			.map((icon) => `${colourCode(icon.color)}${icon.glyph}`)
			.join("");
		parts.push(icons);
	}
	const front = level === "full" ? look.tags?.front : null;
	const back = level === "full" ? look.tags?.back : null;
	const fits = fitName(
		{ back: back?.text, front: front?.text, name: look.name },
		NAME_ROOM.gameChat,
		byteLength
	);
	if (level === "full" && look.title) {
		parts.push(
			mark("title", `${colourCode(look.title.color)}${look.title.text}`)
		);
	}
	if (front && fits.front) {
		parts.push(drawTag(front));
	}
	if (level === "full" && look.birthday) {
		parts.push(BIRTHDAY);
	}
	parts.push(
		mark(
			"name",
			level === "bare" ? look.name : `${colourCode(look.color)}${look.name}`
		)
	);
	if (back && fits.back) {
		parts.push(drawTag(back));
	}
	return parts.filter(Boolean).join(" ").replace(SPACE_RE, NO_BREAK_SPACE);
}

interface Place {
	at: number;
	length: number;
	look: MentionLook;
}

/** A drawn line without its colour codes. */
interface BareLine {
	/** Where each character of `text` is in the drawn line, and its end. */
	at: number[];
	text: string;
}

/** Rainbow chat (#168) has colour codes inside a "@name": look for it without them. */
function bareLine(styled: string): BareLine {
	const at: number[] = [];
	let text = "";
	let from = 0;
	const add = (to: number) => {
		for (let i = from; i < to; i += 1) {
			at.push(i);
		}
		text += styled.slice(from, to);
	};
	for (const match of styled.matchAll(CODE_RE)) {
		add(match.index);
		from = match.index + match[0].length;
	}
	add(styled.length);
	at.push(styled.length);
	return { at, text };
}

/** A whole "@name" at `from` of the bare text: nothing of a longer word around it. */
function standsAlone(
	{ at, text }: BareLine,
	from: number,
	length: number
): boolean {
	// A colour code between two characters parts them too.
	const joined = (i: number) => (at[i] ?? 0) - (at[i - 1] ?? 0) === 1;
	const end = from + length;
	return !(
		(from > 0 && joined(from) && isWordChar(text[from - 1])) ||
		(joined(end) && isWordChar(text[end]))
	);
}

/**
 * Where the mentions are in the drawn line, in order. The message normally
 * ends the line as typed; the game may have changed it (a spoiler, an easter
 * egg), then each "@name" is looked for from the end.
 */
function placesIn(
	styled: string,
	message: string,
	mentions: readonly DrawnMention[]
): Place[] {
	if (styled.endsWith(message)) {
		const offset = styled.length - message.length;
		return mentions.map(({ length, look, start }) => ({
			at: offset + start,
			length,
			look,
		}));
	}
	const bare = bareLine(styled);
	const placeOf = (from: number, length: number, look: MentionLook): Place => {
		const at = bare.at[from] ?? 0;
		return { at, length: (bare.at[from + length - 1] ?? at) + 1 - at, look };
	};
	if (bare.text.endsWith(message)) {
		const offset = bare.text.length - message.length;
		return mentions.map(({ length, look, start }) =>
			placeOf(offset + start, length, look)
		);
	}
	const places: Place[] = [];
	let end = bare.text.length;
	for (const { length, look, start } of [...mentions].reverse()) {
		const typed = message.slice(start, start + length);
		let at = end < length ? -1 : bare.text.lastIndexOf(typed, end - length);
		while (at > 0 && !standsAlone(bare, at, length)) {
			at = bare.text.lastIndexOf(typed, at - 1);
		}
		if (at >= 0) {
			places.unshift(placeOf(at, length, look));
			end = at;
		}
	}
	return places;
}

/** The colour the line has at `at`: the text after a name goes on in it. */
const colourAt = (styled: string, at: number): string =>
	styled.slice(0, at).match(CODE_RE)?.at(-1) ?? "\u0001";

function drawAt(styled: string, places: readonly Place[], level: NameLevel) {
	let out = "";
	let from = 0;
	for (const { at, length, look } of places) {
		out += styled.slice(from, at) + drawName(look, level);
		from = at + length;
		// Nothing follows, or the name took no colour of its own.
		if (level !== "bare" && from < styled.length) {
			out += colourAt(styled, from);
		}
	}
	return out + styled.slice(from);
}

/**
 * `styled` (a line as the game draws it, `message` in it) with the full name
 * of each mentioned player in place of what was typed. `before` is the bytes
 * the game puts in front of it. Every name gets the best look with which the
 * whole line still fits in one; a line too long for that anyway keeps the
 * paint, and only what would not fit in the game's buffer stays as typed.
 */
export function drawMentions(
	styled: string,
	message: string,
	mentions: readonly DrawnMention[],
	before = 0
): string {
	let places = placesIn(styled, message, mentions);
	for (const level of NAME_LEVELS) {
		const line = drawAt(styled, places, level);
		if (before + byteLength(line) <= CHAT_LINE_BYTES) {
			return line;
		}
	}
	while (places.length > 0) {
		const line = drawAt(styled, places, "paint");
		if (byteLength(line) <= STYLED_LINE_BYTES) {
			return line;
		}
		places = places.slice(0, -1);
	}
	return styled;
}

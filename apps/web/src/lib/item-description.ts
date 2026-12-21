// One reading of an item description for every page that shows one (#1257).
// Descriptions can hold real line breaks (the staff editor's textarea, a
// workshop submission) or, in legacy rows, a written backslash-n. Pages show
// the breaks (`ITEM_DESCRIPTION_CLASS`); meta tags and JSON-LD take one line.
import { plainText } from "@hype/contracts/colour-codes";

/**
 * Classes of a block that shows a description: its line breaks kept, runs of
 * spaces folded, and a long word or link wrapped instead of widening a phone.
 */
export const ITEM_DESCRIPTION_CLASS = "whitespace-pre-line break-words";

const ESCAPED_BREAK = /\\r\\n|\\n/g;
const ESCAPED_CR = /\\r/g;
const CARRIAGE_RETURN = /\r\n?/g;
const LINE_END_SPACE = /[ \t]+\n/g;
const BLANK_LINES = /\n{3,}/g;
const WHITESPACE = /\s+/g;

/**
 * The description as players read it, line breaks kept: written `\n` become
 * real breaks, Windows breaks become `\n`, and at most one blank line stands
 * between paragraphs. "" for none.
 */
export function itemDescriptionText(text: string | null | undefined): string {
	return (text ?? "")
		.replace(ESCAPED_BREAK, "\n")
		.replace(ESCAPED_CR, "")
		.replace(CARRIAGE_RETURN, "\n")
		.replace(LINE_END_SPACE, "\n")
		.replace(BLANK_LINES, "\n\n")
		.trim();
}

/**
 * The description on one line, for a meta description, an OG card or JSON-LD:
 * colour codes out, every line break and run of spaces one space.
 */
export function itemDescriptionLine(text: string | null | undefined): string {
	return plainText(itemDescriptionText(text)).replace(WHITESPACE, " ").trim();
}

/** Written out in full so Tailwind keeps each class. */
const LINE_CLAMP: Record<number, string> = {
	1: "line-clamp-1",
	2: "line-clamp-2",
	3: "line-clamp-3",
	4: "line-clamp-4",
	5: "line-clamp-5",
	6: "line-clamp-6",
};
const MOST_LINES = 6;

/**
 * The clamp of a short description block: `fewest` lines for one long
 * paragraph, but a description written on several short lines keeps every
 * line (up to six), so a three-line description is not cut after two.
 */
export function itemDescriptionClamp(
	text: string | null | undefined,
	fewest = 2
): string {
	const shown = itemDescriptionText(text);
	const lines = shown ? shown.split("\n").length : 0;
	const n = Math.min(Math.max(lines, fewest, 1), MOST_LINES);
	return LINE_CLAMP[n] ?? "line-clamp-2";
}

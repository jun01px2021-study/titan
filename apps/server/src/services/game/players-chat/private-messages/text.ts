// Private message texts and names as a game server prints them (#1967).

const SPACE_RE = /\s+/gu;
// biome-ignore lint/suspicious/noControlCharactersInRegex: colour bytes of the game chat
const CONTROL_RE = /[\u0000-\u001F\u007F]/gu;

/**
 * A text on one line. Braces are the colour markup of the game chat, so they
 * become parentheses: every word a player wrote stays.
 */
export const messageLine = (text: string): string =>
	text
		.replace(SPACE_RE, " ")
		.replace(CONTROL_RE, "")
		.replaceAll("{", "(")
		.replaceAll("}", ")")
		.trim();

/** At most `max` bytes of UTF-8, never half a character. */
export function cutBytes(text: string, max: number): string {
	if (Buffer.byteLength(text) <= max) {
		return text;
	}
	let used = 0;
	let out = "";
	for (const char of text) {
		used += Buffer.byteLength(char);
		if (used > max) {
			break;
		}
		out += char;
	}
	return out.trimEnd();
}

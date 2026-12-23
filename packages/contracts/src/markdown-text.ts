// The words of a Markdown text without its marks, for one-line previews such
// as the quote in a notification. It also reads a text that was cut in the
// middle of a link or picture, as stored previews are.

/** `![alt](url "title")`, also when the cut falls inside it. */
const IMAGE_RE =
	/!\[[^\]\n]*(?:\]\([^\s)]*(?:\s+"[^"\n]*"?)?\)?|\]?(?:\.\.)?$)/gu;
/** `[text](url)`, also when the cut falls inside the address. */
const LINK_RE = /\[([^\]\n]+)\]\([^\s)]*(?:\s+"[^"\n]*"?)?\)?/gu;
/** Headings, quotes and bullets at the start of a line. */
const LINE_MARK_RE = /^[ \t]*(?:#{1,6}[ \t]+|>[ \t]?|[-*+][ \t]+)+/gmu;
/** `**bold**`, `__bold__` and `~~struck~~`. */
const DOUBLE_RE = /(\*\*|__|~~)(?=\S)([^\n]+?)(?<=\S)\1/gu;
/** `*slanted*` and `_slanted_`, not `snake_case` or `2 * 3`. */
const SINGLE_RE = /(?<![\w*])([*_])(?=\S)([^*_\n]+)(?<=\S)\1(?![\w*])/gu;
const CODE_RE = /`+([^`\n]+)`+/gu;
/** Bold that opened before the cut. */
const OPEN_BOLD_RE = /(?<!\S)\*\*(?=\S)/gu;
const SPACES_RE = /\s+/gu;

/** One line of plain words; empty when the text is only a picture. */
export const markdownText = (text: string): string =>
	text
		.replace(IMAGE_RE, " ")
		.replace(LINK_RE, "$1")
		.replace(LINE_MARK_RE, "")
		.replace(DOUBLE_RE, "$2")
		.replace(SINGLE_RE, "$2")
		.replace(OPEN_BOLD_RE, "")
		.replace(CODE_RE, "$1")
		.replace(SPACES_RE, " ")
		.trim();

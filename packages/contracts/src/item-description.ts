/**
 * The one line-break rule of item descriptions (#1257). A description is
 * stored with real LF line breaks, once: no CRLF, no lone CR, no escaped
 * `\n` text, at most one empty line between paragraphs. Every write path
 * (staff editor, workshop submission, accept into the shop, released items,
 * the StoreItem model setter) stores `normalizeItemDescription(text)`; the
 * readers (site, game sync) run `decodeItemDescription`, which also reads
 * legacy rows that still hold escaped `\n` or raw CRLF.
 */

/** Escaped line breaks of legacy MySQL rows and pasted plugin text. */
const ESCAPED_CRLF_RE = /\\r\\n|\\n|\\r/g;
const CRLF_RE = /\r\n?/g;
/** Spaces and tabs at the end of a line. */
const TRAILING_SPACE_RE = /[ \t]+\n/g;
/** Three or more line breaks: more than one empty line. */
const EXTRA_BREAKS_RE = /\n{3,}/g;

/** Most line breaks in a row a description keeps (one empty line). */
export const ITEM_DESCRIPTION_MAX_BREAKS = 2;

/**
 * Canonical stored form of an item description: NFC, CRLF and CR to LF,
 * escaped `\n` / `\r\n` text to a real LF, no spaces before a line break, at
 * most 2 line breaks in a row, trimmed.
 */
export const normalizeItemDescription = (
	text: string | null | undefined
): string =>
	(text ?? "")
		.normalize("NFC")
		.replace(ESCAPED_CRLF_RE, "\n")
		.replace(CRLF_RE, "\n")
		.replace(TRAILING_SPACE_RE, "\n")
		.replace(EXTRA_BREAKS_RE, "\n".repeat(ITEM_DESCRIPTION_MAX_BREAKS))
		.trim();

const ESCAPED_SQUOTE_RE = /\\'/g;
const ESCAPED_DQUOTE_RE = /\\"/g;

/**
 * A stored description as readers show it: legacy escaped quotes undone and
 * the line breaks in the canonical form (old rows may still hold escaped
 * `\n` or raw CRLF). The text keeps real LF breaks; a display that needs
 * another encoding (KeyValues, HTML) encodes them itself, once.
 */
export const decodeItemDescription = (
	text: string | null | undefined
): string =>
	normalizeItemDescription(
		(text ?? "").replace(ESCAPED_SQUOTE_RE, "'").replace(ESCAPED_DQUOTE_RE, '"')
	);

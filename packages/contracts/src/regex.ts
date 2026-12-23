const REGEX_SPECIALS = /[.*+?^${}()|[\]\\]/g;

/** Escape user text for a literal match inside a `RegExp` / `$regex`. */
export const escapeRegex = (text: string): string =>
	text.replace(REGEX_SPECIALS, "\\$&");

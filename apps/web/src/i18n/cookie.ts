/** The language picked in this browser; none while the browser decides. */
export const LANGUAGE_COOKIE = "titan-language";

const YEAR = 60 * 60 * 24 * 365;

/** Keeps the picked language in this browser; empty forgets it. */
export function rememberLanguage(code: string): void {
	// biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API is not in every supported browser yet.
	document.cookie = `${LANGUAGE_COOKIE}=${code}; path=/; max-age=${code ? YEAR : 0}; samesite=lax`;
}

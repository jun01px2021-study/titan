/**
 * Where a sign-in goes back to. The address comes from a query or a link
 * anyone can write, so it is checked before every use: only a place on this
 * site passes, and a link can never lead to another one.
 */

/** Only its origin matters: an address that leaves it is on another site. */
const HERE = "https://titan.invalid";
/** Longer than any page's address; the link has to fit in an email. */
const PAGE_MAX_LENGTH = 500;
/** The API and sign-in; an escaped letter (`/%61pi/`) could hide them. */
const NOT_A_PAGE_RE = /^\/+(?:(?:api|login)(?:\/|$)|[^/]*%)/i;

const onThisSite = (value: string): URL | null => {
	if (!(value.startsWith("/") && URL.canParse(value, HERE))) {
		return null;
	}
	// Browsers read `//`, `/\` and `/<tab>/` as another host; so does URL.
	const url = new URL(value, HERE);
	return url.origin === HERE ? url : null;
};

/** `value` when it is a path on this site, else undefined. */
export const safeReturnPath = (value?: string | null): string | undefined =>
	value && onThisSite(value) ? value : undefined;

/**
 * `value` when it is a page of this site other than the home page and the
 * sign-in pages, else undefined. For a sign-in link by email: whoever asked
 * for it chose the page, so it never starts something in the API.
 */
export function safeReturnPage(value?: string | null): string | undefined {
	if (!value || value.length > PAGE_MAX_LENGTH) {
		return;
	}
	const url = onThisSite(value);
	if (!url) {
		return;
	}
	return value === "/" || NOT_A_PAGE_RE.test(url.pathname) ? undefined : value;
}

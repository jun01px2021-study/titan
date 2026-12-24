/**
 * GIFs in posts and comments (#239). KLIPY's terms want its requests to come
 * from the player's own browser, so the page asks it directly (the site
 * package's lib/klipy.ts); our server never does. It only hands out the key:
 *
 *   GET  /api/social/gifs     whether GIFs are on, and the key     signed in
 *
 * Import-free, so a page can read this without pulling in a schema.
 */

export const GIFS_PATH = "/api/social/gifs";

/** Characters of one search. */
export const GIF_QUERY_MAX = 80;

/** Where the page asks for GIFs: `connect-src` of the web app allows it. */
export const GIF_API_ORIGIN = "https://api.klipy.com";

/** Every host KLIPY serves its pictures from (its Network Requirements page). */
export const GIF_MEDIA_HOSTS = [
	"static.klipy.com",
	"static1.klipy.com",
	"static2.klipy.com",
] as const;

/** What would end or break the address inside `![](...)`. */
const BREAKS_MARKDOWN_RE = /[\s()<>\\]/;

/** True for an https address on KLIPY's own media hosts. */
export function isGifMediaUrl(address: string): boolean {
	if (BREAKS_MARKDOWN_RE.test(address) || !URL.canParse(address)) {
		return false;
	}
	const url = new URL(address);
	return (
		url.protocol === "https:" &&
		url.port === "" &&
		url.username === "" &&
		url.password === "" &&
		GIF_MEDIA_HOSTS.some((host) => host === url.hostname)
	);
}

/** GET /api/social/gifs. */
export interface GifConfig {
	/** False: the server has no key, and the site shows no GIF button. */
	enabled: boolean;
	/** KLIPY's key for browsers; null while `enabled` is false. */
	key: string | null;
}

// Which website post an in-game news link opens (titantf/titan#341): a
// titan.tf blog post, patch note or activity post carries the likes the
// `!news` menu shows. Pure (no database): news-likes.ts looks the post up.

/** The website post a news link points at. */
export type NewsPostRef =
	| { id: string; kind: "blog" }
	| { kind: "patch"; number: string }
	| { id: string; kind: "post" };

export const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;
/** Blog posts imported from the old site keep their numeric id in the URL. */
export const LEGACY_ID_RE = /^\d{1,9}$/;
/** `/patches/<number>`: a version string such as "2.5" or "2.1.9b". */
const PATCH_NUMBER_RE = /^[\w.-]{1,32}$/;
const WWW_RE = /^www\./;

const bareHost = (host: string) => host.toLowerCase().replace(WWW_RE, "");

function siteHost(origin: string): string | null {
	try {
		return bareHost(new URL(origin).hostname);
	} catch {
		return null;
	}
}

/**
 * The blog post, patch note or activity post an in-game news link opens on
 * this site, or null (another site, another page, not a URL).
 */
export function newsPostRef(link: string, origin: string): NewsPostRef | null {
	const home = siteHost(origin);
	let url: URL;
	try {
		url = new URL(link.trim());
	} catch {
		return null;
	}
	if (
		!home ||
		(url.protocol !== "https:" && url.protocol !== "http:") ||
		bareHost(url.hostname) !== home
	) {
		return null;
	}
	const parts = url.pathname.split("/").filter(Boolean);
	if (parts.length !== 2) {
		return null;
	}
	const [section, key] = parts as [string, string];
	if (
		section === "blog" &&
		(OBJECT_ID_RE.test(key) || LEGACY_ID_RE.test(key))
	) {
		return { id: key, kind: "blog" };
	}
	if (section === "patches" && key !== "new" && PATCH_NUMBER_RE.test(key)) {
		return { kind: "patch", number: key };
	}
	if (section === "activity" && OBJECT_ID_RE.test(key)) {
		return { id: key, kind: "post" };
	}
	return null;
}

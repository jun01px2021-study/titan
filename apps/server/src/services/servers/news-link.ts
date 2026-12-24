// Which website post an in-game news link opens (titantf/titan#341): a
// titan.tf update, blog post, old patch note or activity post carries the likes
// the `!news` menu shows. Pure (no database): news-likes.ts looks the post up.
import {
	UPDATE_SLUG_MAX,
	UPDATE_SLUG_RE,
} from "@hype/contracts/updates-limits";
import { isObjectIdString } from "@hype/db/lib/text";

/** The website post a news link points at. */
export type NewsPostRef =
	| { id: string; kind: "blog" }
	| { kind: "patch"; number: string }
	| { id: string; kind: "post" }
	| { kind: "update"; slug: string };

/** Blog posts imported from the old site keep their numeric id in the URL. */
export const LEGACY_ID_RE = /^\d{1,9}$/;
/** `/patches/<number>`: a version string such as "2.5" or "2.1.9b". */
const PATCH_NUMBER_RE = /^[\w.-]{1,32}$/;
/** Every entry's address ends in its day: `new-map-2026-12-24`, maybe `-2`. */
const DATED_RE = /-\d{4}-\d{2}-\d{2}(?:-\d+)?$/;
const WWW_RE = /^www\./;

const bareHost = (host: string) => host.toLowerCase().replace(WWW_RE, "");

function siteHost(origin: string): string | null {
	try {
		return bareHost(new URL(origin).hostname);
	} catch {
		return null;
	}
}

/** One entry of the Updates page, not one of its feeds. */
const isUpdateSlug = (key: string): boolean =>
	key.length <= UPDATE_SLUG_MAX &&
	DATED_RE.test(key) &&
	UPDATE_SLUG_RE.test(key);

/**
 * The update, blog post, patch note or activity post an in-game news link opens
 * on this site, or null (another site, another page, not a URL).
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
	if (section === "blog" && (isObjectIdString(key) || LEGACY_ID_RE.test(key))) {
		return { id: key, kind: "blog" };
	}
	if (section === "patches" && key !== "new" && PATCH_NUMBER_RE.test(key)) {
		return { kind: "patch", number: key };
	}
	if (section === "updates" && isUpdateSlug(key)) {
		return { kind: "update", slug: key };
	}
	if (section === "activity" && isObjectIdString(key)) {
		return { id: key, kind: "post" };
	}
	return null;
}

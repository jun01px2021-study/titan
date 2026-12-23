/**
 * Link cards on posts (#237): what a card holds, its limits, and which link
 * of a post gets one. A post shows at most one card, for its first link that
 * is not a picture, a video or a mention. No imports: client components use
 * this file directly (zod-free.test.ts).
 */

/**
 * `large`: a wide picture over the text; `compact`: a small square picture
 * beside it; `text`: no picture.
 */
export type LinkCardLayout = "compact" | "large" | "text";

export interface LinkCardImage {
	/** Pixel size, when the server could read it (from the picture itself). */
	height: number | null;
	/** An https address the server checked is a real picture. */
	url: string;
	width: number | null;
}

export interface LinkCard {
	/** May be empty when the page has a title only. */
	description: string;
	/** The host shown on the card, without `www.`. */
	domain: string;
	image: LinkCardImage | null;
	layout: LinkCardLayout;
	/** The page's own name (og:site_name), when it gives one. */
	siteName: string | null;
	title: string;
	/** The address the post links to (the card opens this). */
	url: string;
}

/** Longest address that gets a card. */
export const LINK_CARD_URL_MAX = 2048;
export const LINK_CARD_TITLE_MAX = 200;
export const LINK_CARD_DESCRIPTION_MAX = 300;
export const LINK_CARD_SITE_NAME_MAX = 80;
/** A picture at least this wide (and wider than tall) gets the large card. */
export const LINK_CARD_LARGE_MIN_WIDTH = 400;

const WEB_ADDRESS = /^https?:\/\//i;
/** Pictures, video and sound files: the post shows them, not a card. */
const MEDIA_FILE =
	/\.(?:apng|avif|bmp|gif|jpe?g|m4a|m4v|mov|mp3|mp4|ogg|ogv|png|svg|wav|webm|webp)$/i;
const TAG_RE = /<(\/?)([a-zA-Z][\w-]*)([^>]*)>/g;
const ATTR_RE = /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const AMP_RE = /&amp;/gi;
const SPOILER_CLASS = /(?:^|\s)(?:fm-)?spoiler(?:\s|$)/;
const MENTION_CLASS = /(?:^|\s)mention(?:\s|$)/;
const PAGE_CLASS = /(?:^|\s)page-mention(?:\s|$)/;
const WWW_RE = /^www\./;
const LINKISH_RE = /https?:\/\/|www\.\w/i;

function attributesOf(raw: string): Map<string, string> {
	const out = new Map<string, string>();
	for (const match of raw.matchAll(ATTR_RE)) {
		out.set(
			(match[1] ?? "").toLowerCase(),
			(match[2] ?? match[3] ?? "").replace(AMP_RE, "&")
		);
	}
	return out;
}

/**
 * The address a link card may be drawn for, or null: an absolute http(s)
 * address with a host, not too long, not a media file.
 */
export function cardableUrl(href: string): string | null {
	if (!WEB_ADDRESS.test(href) || href.length > LINK_CARD_URL_MAX) {
		return null;
	}
	let url: URL;
	try {
		url = new URL(href);
	} catch {
		return null;
	}
	if (
		!url.hostname ||
		url.username ||
		url.password ||
		MEDIA_FILE.test(url.pathname)
	) {
		return null;
	}
	return url.href;
}

/** The spoiler a tag walk is inside of: its tag name and nesting depth. */
interface Spoiler {
	depth: number;
	tag: string;
}

/**
 * Whether a tag is inside a spoiler (and so skipped). Tags named like the
 * spoiler's own tag open and close nested levels.
 */
function insideSpoiler(
	spoiler: Spoiler,
	tag: string,
	closing: boolean
): boolean {
	if (spoiler.depth === 0) {
		return false;
	}
	if (tag === spoiler.tag) {
		spoiler.depth += closing ? -1 : 1;
	}
	return true;
}

/**
 * The attributes of an opening `<a>`, or null for another tag. A tag with the
 * spoiler class starts a spoiler.
 */
function openingLink(
	tag: string,
	rawAttributes: string,
	spoiler: Spoiler
): Map<string, string> | null {
	const attrs = attributesOf(rawAttributes);
	if (SPOILER_CLASS.test(attrs.get("class") ?? "")) {
		spoiler.tag = tag;
		spoiler.depth = 1;
		return null;
	}
	return tag === "a" ? attrs : null;
}

/** The card address an opening tag offers, or null. Mentions offer none. */
function openingTagLink(
	tag: string,
	rawAttributes: string,
	spoiler: Spoiler
): string | null {
	const attrs = openingLink(tag, rawAttributes, spoiler);
	return attrs && !MENTION_CLASS.test(attrs.get("class") ?? "")
		? cardableUrl(attrs.get("href") ?? "")
		: null;
}

/**
 * The link of a post's sanitized HTML that gets the card, or null. Links in
 * a spoiler, @mentions, site paths and media files are skipped. A post with
 * an embedded video already shows that video's card, so it gets none.
 */
export function cardLinkOf(html: string): string | null {
	if (!html.includes("<a")) {
		return null;
	}
	const spoiler: Spoiler = { depth: 0, tag: "" };
	for (const match of html.matchAll(TAG_RE)) {
		const closing = match[1] === "/";
		const tag = (match[2] ?? "").toLowerCase();
		if (tag === "iframe") {
			return null;
		}
		if (insideSpoiler(spoiler, tag, closing) || closing) {
			continue;
		}
		const url = openingTagLink(tag, match[3] ?? "", spoiler);
		if (url) {
			// An embed later in the post still wins over the link.
			return html.includes("<iframe") ? null : url;
		}
	}
	return null;
}

/**
 * The addresses of the mentioned pages (#1757) of a post's sanitized HTML, in
 * order. One in a spoiler is left out: its card would tell what is hidden.
 */
export function pageLinksOf(html: string): string[] {
	const links: string[] = [];
	const spoiler: Spoiler = { depth: 0, tag: "" };
	for (const match of html.matchAll(TAG_RE)) {
		const closing = match[1] === "/";
		const tag = (match[2] ?? "").toLowerCase();
		if (insideSpoiler(spoiler, tag, closing) || closing) {
			continue;
		}
		const attrs = openingLink(tag, match[3] ?? "", spoiler);
		if (attrs && PAGE_CLASS.test(attrs.get("class") ?? "")) {
			links.push(attrs.get("href") ?? "");
		}
	}
	return links;
}

/** The host shown on a card: `www.example.com` is `example.com`. */
export function cardDomain(url: string): string {
	try {
		return new URL(url).hostname.replace(WWW_RE, "");
	} catch {
		return "";
	}
}

/**
 * Whether a draft's text may hold a link worth asking the server about (the
 * composer asks for a preview only then).
 */
export const mayHoldLink = (text: string): boolean => LINKISH_RE.test(text);

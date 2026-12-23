/**
 * Pages in a text (#1757): how a mentioned giveaway, contract, shop item or
 * market listing is written and read, shared by the server (which draws the
 * link and answers its card) and every text box on the site.
 *
 * A picked page is stored as `#[Giveaway](/arcade/giveaways/12)`: like a
 * player mention (./mentions) and an item (./item-mentions) it is a Markdown
 * link, so any reader shows a working link. The label is only the kind, never
 * the page's own name: a private, deleted or 18+ page cannot tell its name
 * through the text, a notification or an excerpt. Readers get the name with
 * the card, when they may see it. A bare titan.tf address of such a page is
 * read as the same mention.
 *
 * A new kind is one entry in `PAGE_KINDS` here and one source on the server
 * (services/social/page-mentions). No imports: the editors use this file.
 */

/** Pages one text shows a card for (more stay pills). */
export const PAGE_MENTION_MAX = 10;
/** Cards one request may ask for: a page of posts. */
export const PAGE_CARDS_MAX = 60;
/** Longest search for a page. */
export const PAGE_QUERY_MAX = 64;

export type PageKind = "contract" | "giveaway" | "listing" | "shop";

/** A page a text names. */
export interface PageTarget {
	kind: PageKind;
	/** What its address says it is: an id or a number, lower case. */
	ref: string;
}

interface PageKindRule {
	/** 18+: no card and no search result for who may not open it. */
	adult?: true;
	href: (ref: string) => string;
	/** An item card (#1429) has the same address: only the label differs. */
	itemPage?: true;
	/** One of them, and what the stored link says. */
	label: string;
	/** All of them, over a group of search results. */
	many: string;
	/** The query field that names it; without one it is the path's end. */
	param?: string;
	/** The page's path, up to the name in it. */
	path: string;
	ref: RegExp;
}

/** A definition or document id, or a number of the old site. */
const ID_OR_NUMBER_RE = /^(?:[a-f0-9]{24}|\d{1,9})$/u;
const ID_RE = /^[a-f0-9]{24}$/u;

/** Every kind, in the order the pickers show them. */
export const PAGE_KINDS: Readonly<Record<PageKind, PageKindRule>> = {
	giveaway: {
		adult: true,
		href: (ref) => `/arcade/giveaways/${ref}`,
		label: "Giveaway",
		many: "Giveaways",
		path: "/arcade/giveaways/",
		ref: ID_OR_NUMBER_RE,
	},
	contract: {
		href: (ref) => `/contracts/campaign?set=${ref}`,
		label: "Contract",
		many: "Contracts",
		param: "set",
		path: "/contracts/campaign",
		ref: ID_RE,
	},
	shop: {
		href: (ref) => `/shop?item=${ref}`,
		itemPage: true,
		label: "Shop item",
		many: "Shop",
		param: "item",
		path: "/shop",
		ref: ID_OR_NUMBER_RE,
	},
	listing: {
		href: (ref) => `/market/${ref}`,
		itemPage: true,
		label: "Market listing",
		many: "Market",
		path: "/market/",
		ref: ID_OR_NUMBER_RE,
	},
};

export const PAGE_KIND_LIST = Object.keys(PAGE_KINDS) as PageKind[];

export const isPageKind = (value: string): value is PageKind =>
	Object.hasOwn(PAGE_KINDS, value);

/* -------------------------------- the card -------------------------------- */

/** One line of a card. An amount of credits has its cents beside the text. */
export interface PageFact {
	cents?: number;
	label: string;
	value: string;
}

/** The item a page is about, for its picture in the item frame. */
export interface PageItem {
	fn: string;
	id: string;
	image: string;
	name: string;
	quality: string;
	type: string;
}

export interface ShownPage extends PageTarget {
	/** What the page is opened for ("Enter"). */
	action: string;
	facts: PageFact[];
	href: string;
	/** Address of a picture, for a page that is not one item. */
	image: string | null;
	item: PageItem | null;
	/** The reader's own progress. */
	progress: { done: number; goal: number } | null;
	state: "shown";
	/** The moment the card counts down to. */
	time: { at: string; label: "Ends" | "Opens" } | null;
	title: string;
}

/**
 * What a reader gets for a page. `closed`: 18+ and they have not said they
 * are an adult; `gone`: deleted, private or never there. Neither says more.
 */
export type PageCard = ShownPage | (PageTarget & { state: "closed" | "gone" });

/** A page the pickers offer. */
export interface PageHit extends PageTarget {
	description: string;
	image: string | null;
	item: { quality: string; type: string } | null;
	title: string;
}

/* ------------------------------- addresses -------------------------------- */

export const pageTargetHref = ({ kind, ref }: PageTarget): string =>
	PAGE_KINDS[kind].href(ref);

/** One key per page: `giveaway:12`. */
export const pageKey = ({ kind, ref }: PageTarget): string => `${kind}:${ref}`;

/** The page a key names, or null. */
export function pageOfKey(key: string): PageTarget | null {
	const at = key.indexOf(":");
	const kind = key.slice(0, at);
	const ref = key.slice(at + 1);
	return at > 0 && isPageKind(kind) && PAGE_KINDS[kind].ref.test(ref)
		? { kind, ref }
		: null;
}

const HASH_RE = /#.*$/u;
const END_SLASH_RE = /\/$/u;

/** The page an own-site path names, or null when it names none. */
export function pageTargetOf(href: string): PageTarget | null {
	const [path = "", query = ""] = href.replace(HASH_RE, "").split("?", 2);
	const page = path.replace(END_SLASH_RE, "");
	for (const kind of PAGE_KIND_LIST) {
		const rule = PAGE_KINDS[kind];
		let ref = "";
		if (rule.param) {
			ref =
				page === rule.path
					? (new URLSearchParams(query).get(rule.param) ?? "")
					: "";
		} else if (page.startsWith(rule.path)) {
			ref = page.slice(rule.path.length);
		}
		ref = ref.toLowerCase();
		if (rule.ref.test(ref)) {
			return { kind, ref };
		}
	}
	return null;
}

const SITE_RE = /^https?:\/\/(?:www\.)?titan\.tf(?=\/)/iu;

/** The same for a whole titan.tf address. */
export const pageTargetOfUrl = (url: string): PageTarget | null =>
	SITE_RE.test(url) ? pageTargetOf(url.replace(SITE_RE, "")) : null;

/** The page a stored link names. An item card keeps its own name (#1429). */
export function pageOfLink(label: string, href: string): PageTarget | null {
	const target = pageTargetOf(href);
	if (!target) {
		return null;
	}
	const rule = PAGE_KINDS[target.kind];
	return rule.itemPage && label !== rule.label ? null : target;
}

/** The stored form of a page: `#[Giveaway](/arcade/giveaways/12)`. */
export const pageToken = (target: PageTarget): string =>
	`#[${PAGE_KINDS[target.kind].label}](${pageTargetHref(target)})`;

/* -------------------------------- in a text -------------------------------- */

/** Inline and fenced code: pages there are text. */
const CODE_SPLIT_RE = /(```[\s\S]*?```|`[^`\n]*`)/u;
/**
 * A stored page (groups 1, 2), or a bare titan.tf address (3, 4) at the start
 * of a word: not inside a link, a tag or a quoted attribute.
 */
const PAGE_RE =
	/#\[([^\\[\]\n]{1,80})\]\((\/[^\s()]{1,160})\)|(^|\s)(https?:\/\/(?:www\.)?titan\.tf\/[^\s<>()[\]"'`]{1,160})/giu;
/** What ends a sentence, not an address. */
const URL_END_RE = /[.,!?;:*_~]+$/u;

export interface PageMention extends PageTarget {
	/** A titan.tf address as typed, not a picked page. */
	bare: boolean;
}

/**
 * Rewrites every page outside code. `replace` returns the new text of the
 * page, or null to keep it as written.
 */
export function mapPageMentions(
	text: string,
	replace: (page: PageMention) => string | null
): string {
	return text
		.split(CODE_SPLIT_RE)
		.map((part, index) =>
			index % 2 === 1
				? part
				: part.replace(
						PAGE_RE,
						(
							all: string,
							label: string | undefined,
							href: string | undefined,
							lead: string | undefined,
							address: string | undefined
						) => {
							if (label !== undefined && href) {
								const page = pageOfLink(label, href);
								return (page && replace({ ...page, bare: false })) ?? all;
							}
							const url = (address ?? "").replace(URL_END_RE, "");
							const page = pageTargetOfUrl(url);
							const next = page && replace({ ...page, bare: true });
							return next === null
								? all
								: `${lead ?? ""}${next}${(address ?? "").slice(url.length)}`;
						}
					)
		)
		.join("");
}

/** Whether a text may name a page (saves the full read). */
export const mayNamePages = (text: string): boolean =>
	text.includes("#[") || text.toLowerCase().includes("titan.tf/");

/** The text with each stored page as its kind, for plain-text places. */
export const plainPageMentions = (text: string): string =>
	mapPageMentions(text, ({ bare, kind }) =>
		bare ? null : PAGE_KINDS[kind].label
	);

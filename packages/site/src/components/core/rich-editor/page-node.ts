/**
 * A page in the rich editor (#1757): a giveaway, a contract, a shop item, a
 * listing. One piece the caret steps over, as a player mention is
 * (./mention-node). It is stored as `#[Giveaway](/arcade/giveaways/12)`
 * (`@hype/contracts/page-mentions`), and posts show its live card.
 */

import {
	PAGE_KINDS,
	type PageKind,
	type PageTarget,
	pageOfLink,
	pageTargetHref,
} from "@hype/contracts/page-mentions";
import {
	createSlatePlugin,
	ElementApi,
	KEYS,
	type TElement,
	type TText,
} from "platejs";

import { textOf } from "./item-node";

export const PAGE_KEY = "page_mention";

export interface PageElement extends TElement {
	children: [{ text: "" }];
	kind: PageKind;
	ref: string;
	type: typeof PAGE_KEY;
}

/** Pages in headless editors (the Markdown converter and tests). */
export const BasePagePlugin = createSlatePlugin({
	key: PAGE_KEY,
	node: { isElement: true, isInline: true, isVoid: true },
});

const SITE_RE = /^https?:\/\/(?:www\.)?titan\.tf(?=\/)/u;

export const pageNode = ({ kind, ref }: PageTarget): PageElement => ({
	children: [{ text: "" }],
	kind,
	ref,
	type: PAGE_KEY,
});

export const isPageNode = (node: unknown): node is PageElement =>
	ElementApi.isElement(node) && node.type === PAGE_KEY;

/** The page a link names, right after a `#` (`lead`: the text before it). */
export function linkPage(node: unknown, lead: string): PageElement | null {
	if (
		!(lead.endsWith("#") && ElementApi.isElement(node)) ||
		node.type !== KEYS.link
	) {
		return null;
	}
	const href = String(node.url ?? "").replace(SITE_RE, "");
	const target = pageOfLink(textOf(node), href);
	return target ? pageNode(target) : null;
}

/** A page piece as `#` + link, as Markdown writes it. */
export const pageAsLink = (node: PageElement): [TText, TElement] => [
	{ text: "#" },
	{
		children: [{ text: PAGE_KINDS[node.kind].label }],
		type: KEYS.link,
		url: pageTargetHref(node),
	},
];

/**
 * An item in the rich editor (#1429): one piece the caret steps over, as a
 * player mention is (./mention-node). It is stored as `#[Name](<its page>)`
 * (`@hype/contracts/item-mentions`), and posts show it as an item card.
 */

import {
	type ItemPlace,
	type ItemTarget,
	itemMentionName,
	itemTargetHref,
	itemTargetOf,
} from "@hype/contracts/item-mentions";
import {
	createSlatePlugin,
	ElementApi,
	KEYS,
	type TElement,
	TextApi,
	type TText,
} from "platejs";

export const ITEM_KEY = "item_mention";

export interface ItemElement extends TElement {
	children: [{ text: "" }];
	name: string;
	/** Where its card leads, and the item there. */
	place: ItemPlace;
	ref: string;
	type: typeof ITEM_KEY;
}

/** Items in headless editors (the Markdown converter and tests). */
export const BaseItemPlugin = createSlatePlugin({
	key: ITEM_KEY,
	node: { isElement: true, isInline: true, isVoid: true },
});

const SITE_RE = /^https?:\/\/(?:www\.)?titan\.tf(?=\/)/u;

export const itemNode = (name: string, target: ItemTarget): ItemElement => ({
	children: [{ text: "" }],
	name: itemMentionName(name) || "Item",
	place: target.place,
	ref: target.ref,
	type: ITEM_KEY,
});

export const isItemNode = (node: unknown): node is ItemElement =>
	ElementApi.isElement(node) && node.type === ITEM_KEY;

/** The text straight inside an element. */
export const textOf = (node: TElement): string =>
	node.children
		.map((child) => (TextApi.isText(child) ? child.text : ""))
		.join("");

/** The item a link names: one to an item's page right after a `#` (`lead`). */
export function linkItem(node: unknown, lead: string): ItemElement | null {
	if (
		!(lead.endsWith("#") && ElementApi.isElement(node)) ||
		node.type !== KEYS.link
	) {
		return null;
	}
	const target = itemTargetOf(String(node.url ?? "").replace(SITE_RE, ""));
	return target ? itemNode(textOf(node), target) : null;
}

/** An item piece as `#` + link, as Markdown writes it. */
export const itemAsLink = (node: ItemElement): [TText, TElement] => [
	{ text: "#" },
	{
		children: [{ text: node.name }],
		type: KEYS.link,
		url: itemTargetHref(node),
	},
];

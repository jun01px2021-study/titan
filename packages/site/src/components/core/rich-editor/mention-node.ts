/**
 * A mention in the rich editor (#1224): one piece the caret steps over, like
 * a picture, not `@` plus link text a player can half delete. It is still
 * stored as the token `@[Name](/u/<SteamID64>)` (#770), so posts, the server
 * and the plain text boxes read it as before. Copied text keeps the token, and
 * a pasted token, profile link or posted mention turns back into one piece.
 */

import { itemToken } from "@hype/contracts/item-mentions";
import { mentionName, mentionToken } from "@hype/contracts/mentions";
import { pageToken } from "@hype/contracts/page-mentions";
import {
	createSlatePlugin,
	ElementApi,
	KEYS,
	type TElement,
	TextApi,
	type TText,
	type Value,
} from "platejs";

import {
	ITEM_KEY,
	type ItemElement,
	isItemNode,
	itemAsLink,
	linkItem,
	textOf,
} from "./item-node";
import {
	isPageNode,
	linkPage,
	PAGE_KEY,
	type PageElement,
	pageAsLink,
} from "./page-node";

export const MENTION_KEY = "mention";

export interface MentionElement extends TElement {
	children: [{ text: "" }];
	name: string;
	steamId: string;
	type: typeof MENTION_KEY;
}

/** Mentions in headless editors (the Markdown converter and tests). */
export const BaseMentionPlugin = createSlatePlugin({
	key: MENTION_KEY,
	node: { isElement: true, isInline: true, isVoid: true },
});

/** A profile link: `/u/<id>`, the forum's `/profiles/<id>`, or on titan.tf. */
const PROFILE_URL_RE =
	/^(?:https?:\/\/(?:www\.)?titan\.tf)?\/(?:u|profiles)\/(7656\d{13})\/?$/u;
/** An `@` that starts a mention: not inside a word or an email address. */
const LEAD_AT_RE = /(?:^|[^\p{L}\p{N}_.@])@$/u;

export const mentionNode = (steamId: string, name: string): MentionElement => ({
	children: [{ text: "" }],
	name: mentionName(name) || steamId,
	steamId,
	type: MENTION_KEY,
});

export const isMention = (node: unknown): node is MentionElement =>
	ElementApi.isElement(node) && node.type === MENTION_KEY;

/**
 * The player a link mentions, when it is one: a profile link written `@Name`,
 * or one right after an `@` (`lead`: the text before it).
 */
export function linkMention(
	node: unknown,
	lead: string
): { atBefore: boolean; mention: MentionElement } | null {
	if (!ElementApi.isElement(node) || node.type !== KEYS.link) {
		return null;
	}
	const steamId = PROFILE_URL_RE.exec(String(node.url ?? ""))?.[1];
	if (!steamId) {
		return null;
	}
	const text = textOf(node).trim();
	if (text.startsWith("@")) {
		return { atBefore: false, mention: mentionNode(steamId, text.slice(1)) };
	}
	if (LEAD_AT_RE.test(lead)) {
		return { atBefore: true, mention: mentionNode(steamId, text) };
	}
	return null;
}

/**
 * The piece a link stands for: a player mention, a page (#1757) or an item
 * (#1429). A listing's page is both, so its label says which (`pageOfLink`).
 * `atBefore`: the `@` or `#` before the link is part of it.
 */
export function linkPiece(
	node: unknown,
	lead: string
): {
	atBefore: boolean;
	piece: ItemElement | MentionElement | PageElement;
} | null {
	const found = linkMention(node, lead);
	if (found) {
		return { atBefore: found.atBefore, piece: found.mention };
	}
	const piece = linkPage(node, lead) ?? linkItem(node, lead);
	return piece ? { atBefore: true, piece } : null;
}

type Child = TElement | TText;

/** Each block's stored mentions, items and pages as pieces, all the way. */
function childrenToMentions(children: Child[]): Child[] {
	const out: Child[] = [];
	for (const child of children) {
		const last = out.at(-1);
		const lead = last && TextApi.isText(last) ? last.text : "";
		const found = linkPiece(child, lead);
		if (found) {
			if (found.atBefore && last && TextApi.isText(last)) {
				out[out.length - 1] = { ...last, text: last.text.slice(0, -1) };
			}
			out.push(found.piece, { text: "" });
		} else if (ElementApi.isElement(child)) {
			out.push({ ...child, children: childrenToMentions(child.children) });
		} else {
			out.push(child);
		}
	}
	return out;
}

/** Editor content with stored mentions, items and pages as pieces. */
export const linksToMentions = (value: Value): Value =>
	childrenToMentions(value) as Value;

function childrenToLinks(children: Child[]): Child[] {
	return children.flatMap((child): Child[] => {
		if (isMention(child)) {
			return [
				{ text: "@" },
				{
					children: [{ text: child.name }],
					type: KEYS.link,
					url: `/u/${child.steamId}`,
				},
			];
		}
		if (isItemNode(child)) {
			return itemAsLink(child);
		}
		if (isPageNode(child)) {
			return pageAsLink(child);
		}
		return ElementApi.isElement(child)
			? [{ ...child, children: childrenToLinks(child.children) }]
			: [child];
	});
}

/** Editor content with the pieces as `@` or `#` + link, as Markdown has them. */
export const mentionsToLinks = (value: Value): Value =>
	childrenToLinks(value) as Value;

/** Whether copied content holds a mention, an item or a page anywhere. */
export const hasMention = (nodes: Child[]): boolean =>
	nodes.some(
		(node) =>
			isMention(node) ||
			isItemNode(node) ||
			isPageNode(node) ||
			(ElementApi.isElement(node) && hasMention(node.children))
	);

/** Inline pieces stay on their line; every block ends one. */
const INLINE_TYPES = new Set<string>([
	KEYS.link,
	ITEM_KEY,
	MENTION_KEY,
	PAGE_KEY,
]);

/** Plain text of copied content, with each piece as its stored token. */
export function plainWithTokens(nodes: Child[]): string {
	return nodes
		.map((node) => {
			if (isMention(node)) {
				return mentionToken(node.name, node.steamId);
			}
			if (isItemNode(node)) {
				return itemToken(node.name, node);
			}
			if (isPageNode(node)) {
				return pageToken(node);
			}
			if (TextApi.isText(node)) {
				return node.text;
			}
			const inner = plainWithTokens(node.children);
			return INLINE_TYPES.has(node.type) ? inner : `${inner}\n`;
		})
		.join("");
}

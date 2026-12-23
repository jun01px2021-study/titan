/**
 * Pages in a text on the server (#1757): a mentioned giveaway, contract, shop
 * item or market listing becomes a link the site draws as a pill with a live
 * card. The link says only what kind of page it is; who reads it gets the name
 * with the card, when they may see it (services/social/page-mentions). How a
 * page is written and read is shared with the editors
 * (@hype/contracts/page-mentions).
 */
import { randomUUID } from "node:crypto";
import {
	mapPageMentions,
	mayNamePages,
	PAGE_KINDS,
	pageTargetHref,
} from "@hype/contracts/page-mentions";
import type sanitizeHtml from "sanitize-html";

/**
 * Marks a rendered page link until the sanitizer turns it into
 * `class="page-mention"`. Random per process, so nobody can write it.
 */
const PAGE_LINK_TITLE = `page-${randomUUID()}`;

/** Each page as a Markdown link to it. Runs before the items (`linkItems`). */
export const linkPages = (markdown: string): string =>
	mayNamePages(markdown)
		? mapPageMentions(
				markdown,
				(page) =>
					`[${PAGE_KINDS[page.kind].label}](${pageTargetHref(page)} "${PAGE_LINK_TITLE}")`
			)
		: markdown;

/** Sanitizer step: a marked link gets the class the site draws pills from. */
export function pageAttributes(
	attribs: sanitizeHtml.Attributes
): sanitizeHtml.Attributes {
	if (attribs.title !== PAGE_LINK_TITLE) {
		return attribs;
	}
	const { title: _title, ...rest } = attribs;
	return { ...rest, class: "page-mention" };
}

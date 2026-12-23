/**
 * One renderer for the text of feed posts, feed comments and wall comments,
 * old and new, used by every surface that shows it (feed, profile timeline,
 * post page, wall, notifications, RSS, search).
 *
 * New posts are plain Markdown (`renderContentMarkdown`) and stay exactly as
 * they render today. Posts imported from the legacy site (`legacyId` set)
 * render the way titan.tf showed them: slash escapes undone (until the fix
 * script rewrote the row) along with leftover `\n` / `\"` and HTML entities,
 * the old tags paired and spelled the way the renderer reads them
 * (core/legacy-markup.ts: [quote], [spoiler=Title], [color=red] …), @mentions
 * of old names linked to the player (core/legacy-mentions.ts), codes of emotes
 * that are gone as an emoji or a name (core/legacy-emotes.ts), then the
 * rich-text dialect the old site used ([center], [spoiler], [color: x],
 * [video], :emotes:) on top of Markdown. A legacy post that is nothing but one
 * heading line renders as bold text at body size instead of a page-sized
 * heading.
 *
 * New posts mention players by account (`@[Name](/u/<SteamID64>)`, see
 * @hype/contracts/mentions) or by typed handle; they link to the player under
 * the name they have now. An item in a post, old or new, is a card of the item
 * as it is now (#1429, core/item-links.ts).
 *
 * Mentions and items need a lookup: callers load a `ContentRenderContext` for a page of
 * documents once (`loadContentRenderContext`) and pass it to each render.
 */
import { htmlToPlainText } from "@hype/contracts/html-text";
import { plainItemMentions } from "@hype/contracts/item-mentions";
import { plainMentions } from "@hype/contracts/mentions";
import { plainPageMentions } from "@hype/contracts/page-mentions";
import {
	isLegacyDoc,
	type LegacyTextDoc,
	legacyAwareText,
	maskSpoilers,
} from "@hype/db/lib/legacy-content";
import { excerpt, htmlExcerpt } from "../../lib/sanitize";
import {
	ensureEmoteCache,
	expandLegacyTokensSync,
	hasEmoteImage,
	renderContentMarkdown,
	renderRichTextSync,
} from "../core/format";
import {
	type ItemDirectory,
	linkItems,
	lookupItems,
	mayNameItems,
	NO_ITEMS,
} from "../core/item-links";
import { replaceGoneEmotes } from "../core/legacy-emotes";
import {
	type LegacyItemNames,
	lookupLegacyItemNames,
	NO_LEGACY_ITEM_NAMES,
	numberLegacyItems,
} from "../core/legacy-items";
import { normalizeLegacyMarkup } from "../core/legacy-markup";
import {
	type LegacyMentions,
	linkLegacyMentions,
	NO_LEGACY_MENTIONS,
	resolveLegacyMentions,
} from "../core/legacy-mentions";
import {
	linkMentions,
	lookupMentions,
	type MentionDirectory,
	NO_MENTIONS,
} from "../core/mention-links";

/** A text and who wrote it (only its owner's texts show a private item). */
type ContentDoc = LegacyTextDoc & { authorId?: unknown };

/** Lookups a page of documents shares while rendering. */
export interface ContentRenderContext {
	/** The items old posts name in words (#1429). */
	itemNames?: LegacyItemNames;
	/** The items the texts name (#1429). */
	items?: ItemDirectory;
	mentions: LegacyMentions;
	/** The players new posts mention (#770), under their current names. */
	players?: MentionDirectory;
}

export const EMPTY_CONTENT_CONTEXT: ContentRenderContext = {
	mentions: NO_LEGACY_MENTIONS,
};

/**
 * Load what rendering these documents needs: the players their @mentions
 * name (old and new), the items they show and, for old posts, the emote table.
 */
export async function loadContentRenderContext(
	docs: readonly LegacyTextDoc[]
): Promise<ContentRenderContext> {
	const texts = docs.filter(isLegacyDoc).map(legacyAwareText);
	const fresh = docs
		.filter((doc) => !isLegacyDoc(doc))
		.map(legacyAwareText)
		.filter((text) => text.includes("@"));
	const itemNames = await lookupLegacyItemNames(texts);
	const withItems = docs
		.map((doc) =>
			isLegacyDoc(doc)
				? numberLegacyItems(legacyAwareText(doc), itemNames)
				: legacyAwareText(doc)
		)
		.filter(mayNameItems);
	if (texts.length + fresh.length + withItems.length === 0) {
		return EMPTY_CONTENT_CONTEXT;
	}
	const [mentions, players, items] = await Promise.all([
		texts.length > 0 ? resolveLegacyMentions(texts) : NO_LEGACY_MENTIONS,
		fresh.length > 0 ? lookupMentions(fresh) : NO_MENTIONS,
		lookupItems(withItems),
		texts.length > 0 ? ensureEmoteCache() : undefined,
	]);
	return { itemNames, items, mentions, players };
}

const profileHref = (steamId: string) => `/u/${steamId}`;

/** Line breaks and block ends, which read as a space in plain text. */
const BREAK_RE = /<br\s*\/?>|<\/(?:p|h[1-6]|li|div|blockquote|pre)>/giu;

/** The whole output is one heading element (group 1 = its inner HTML). */
const LONE_HEADING_RE = /^<h([1-6])[^>]*>([\s\S]*)<\/h\1>$/u;

/** A legacy post that is only a heading: bold body text, not a banner. */
export function demoteLoneHeading(html: string): string {
	const match = LONE_HEADING_RE.exec(html.trim());
	if (!match || match[2]?.includes("</h")) {
		return html;
	}
	return `<p><strong>${match[2]}</strong></p>`;
}

/** Clean text of the document (what the API returns as `message`). */
export const contentText = (doc: LegacyTextDoc): string => legacyAwareText(doc);

/**
 * Text for a plain-text line such as a notification: the clean text, with a
 * legacy post's spoilers masked (new posts show brackets as typed).
 */
export const contentPlainSource = (doc: LegacyTextDoc): string =>
	isLegacyDoc(doc)
		? maskSpoilers(normalizeLegacyMarkup(legacyAwareText(doc), "rich"))
		: plainMentions(legacyAwareText(doc));

/** A legacy post's Markdown: tags and emotes repaired, mentions linked. */
const legacySource = (
	text: string,
	context: ContentRenderContext,
	authorId: unknown
): string =>
	linkLegacyMentions(
		linkItems(
			replaceGoneEmotes(
				normalizeLegacyMarkup(
					numberLegacyItems(text, context.itemNames ?? NO_LEGACY_ITEM_NAMES),
					"rich"
				),
				hasEmoteImage
			),
			context.items ?? NO_ITEMS,
			authorId
		),
		context.mentions,
		profileHref
	);

/** Sanitized HTML of the document's text. */
export function renderContentHtml(
	doc: ContentDoc,
	context: ContentRenderContext = EMPTY_CONTENT_CONTEXT
): string {
	const text = legacyAwareText(doc);
	if (!text) {
		return "";
	}
	if (!isLegacyDoc(doc)) {
		const shown = linkItems(text, context.items ?? NO_ITEMS, doc.authorId);
		// A picked player shows their current name (#770).
		return renderContentMarkdown(
			shown.includes("@")
				? linkMentions(shown, context.players ?? NO_MENTIONS)
				: shown
		);
	}
	return demoteLoneHeading(
		renderRichTextSync(
			expandLegacyTokensSync(legacySource(text, context, doc.authorId))
		)
	);
}

/**
 * Plain-text preview for an HTML sink (RSS): spoilers stay hidden and `<`,
 * `>` and `&` stay escaped.
 */
export function contentExcerpt(
	doc: ContentDoc,
	maxLength: number,
	context: ContentRenderContext = EMPTY_CONTENT_CONTEXT
): string {
	const text = legacyAwareText(doc);
	if (!isLegacyDoc(doc)) {
		return excerpt(plainItemMentions(plainPageMentions(text)), maxLength);
	}
	const html = renderRichTextSync(
		expandLegacyTokensSync(
			maskSpoilers(legacySource(text, context, doc.authorId))
		)
	).replace(BREAK_RE, " ");
	return htmlExcerpt(html, maxLength);
}

/**
 * One line of plain text for a place that shows text as it is (a search
 * result's title): no markup, no entities, spoilers hidden.
 */
export function contentPreview(
	doc: ContentDoc,
	maxLength: number,
	context: ContentRenderContext = EMPTY_CONTENT_CONTEXT
): string {
	const text = htmlToPlainText(renderContentHtml(doc, context));
	return text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text;
}

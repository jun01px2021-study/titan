// Ticket bodies are read by staff: a third-party image would load in every
// staff member's browser and report their IP, user agent and read time to
// whoever hosts it (tracking pixel). Only same-site images and emotes are
// shown inline; any other image becomes a plain link to open on purpose.
import { TITAN3_LAUNCH_AT } from "@hype/db/lib/member-numbers";
import sanitizeHtml from "sanitize-html";

import { isEmoteImage, renderContentMarkdown } from "../core/format";

const isSameSite = (src: string) =>
	src.startsWith("/") && !src.startsWith("//");

/** Rewrite <img> outside the same site / emote table to a link. */
export function linkExternalImages(
	html: string,
	isEmote: (src: string) => boolean = isEmoteImage
): string {
	if (!html.includes("<img")) {
		return html;
	}
	return sanitizeHtml(html, {
		// The input is already sanitized HTML; this pass only rewrites <img>.
		allowedAttributes: false,
		allowedTags: false,
		allowVulnerableTags: true,
		transformTags: {
			img: (tagName, attribs) => {
				const src = attribs.src ?? "";
				if (isSameSite(src) || isEmote(src)) {
					return { attribs, tagName };
				}
				const alt = (attribs.alt ?? "").trim();
				return {
					attribs: {
						href: src,
						rel: "nofollow noopener noreferrer ugc",
						target: "_blank",
					},
					tagName: "a",
					text: alt ? `[image: ${alt}]` : "[image]",
				};
			},
		},
	});
}

const WRITTEN_BREAK = /(?:\\r)?\\n/g;

/**
 * A message as it was typed. The old site kept its line breaks as the two
 * characters `\\n`, so a message from before Titan 3 gets real ones back
 * (#1629). Newer messages are left alone: there it is what somebody wrote.
 */
export const ticketText = (message: string, sentAt?: Date | null): string =>
	sentAt && sentAt < TITAN3_LAUNCH_AT
		? message.replace(WRITTEN_BREAK, "\n")
		: message;

/** `renderContentMarkdown` for ticket bodies and replies. */
export const renderTicketMarkdown = (
	markdown: string,
	sentAt?: Date | null
): string =>
	linkExternalImages(renderContentMarkdown(ticketText(markdown, sentAt)));

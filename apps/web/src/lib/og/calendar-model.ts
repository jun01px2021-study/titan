/**
 * The share card and search text of a calendar post (#435): its banner, its
 * title, who wrote it, how it begins and the day it was posted (in UTC: a
 * card is the same for everyone). Pure; load-calendar.ts reads the data.
 */
import { plainText } from "@hype/contracts/colour-codes";
import type { CalendarDetail } from "@hype/contracts/events";
import { htmlToPlainText } from "@hype/contracts/html-text";

import { firstText, seoDate } from "@/lib/seo-schema-content";

import { knownName } from "./arcade-parts";
import type { DetailCardModel } from "./detail-card";
import { clampText } from "./text";

/** The id of `/calendar/<id>`. */
export const CALENDAR_ID_RE = /^[a-f0-9]{24}$/i;

const TITLE_MAX = 120;
const TEXT_MAX = 320;

const titleOf = ({ post }: CalendarDetail) =>
	clampText(plainText(post.title), TITLE_MAX);

/** The card of a calendar post; null for a hidden one. */
export function calendarCard(detail: CalendarDetail): DetailCardModel | null {
	const { author, patch, post } = detail;
	if (!post.visible) {
		return null;
	}
	const title = titleOf(detail);
	const writer = knownName(author);
	const day = seoDate(post.publishedAt);
	return {
		alt: [
			`${title}, a calendar post${writer ? ` by ${writer}` : ""} on titan.tf.`,
			day ? ` Posted ${day}.` : "",
		].join(""),
		art: { kind: "cover", src: post.banner || null },
		facts: [
			...(day ? [{ label: "Posted", value: day }] : []),
			...(patch?.number ? [{ label: "Update", value: patch.number }] : []),
		],
		kind: "Calendar",
		person: writer ? { avatar: author?.avatar || null, name: writer } : null,
		// Spoilers read "(spoiler)".
		text: clampText(htmlToPlainText(post.contentHtml), TEXT_MAX) || null,
		title,
	};
}

/** Title and description of a calendar post's page. */
export function calendarSeo(detail: CalendarDetail): {
	description: string;
	title: string;
} {
	const title = titleOf(detail);
	const writer = knownName(detail.author);
	return {
		description:
			firstText(
				htmlToPlainText(detail.post.contentHtml),
				writer ? `A calendar post by ${writer}.` : null
			) || `${title}, a titan.tf calendar post.`,
		title: `${title} · Calendar`,
	};
}

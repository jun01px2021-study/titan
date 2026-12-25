/**
 * What the cards of posts, replies and votes share (#435): who wrote it, the
 * first picture of its text and its figures. Pure (social-text.test.ts).
 */
import { plainPlayerName } from "@hype/contracts/colour-codes";
import { decodeEntities } from "@hype/contracts/html-text";

import type { DetailCardModel } from "./detail-card";
import { formatCount } from "./text";

/** An id as the pages of posts, replies and votes take it. */
export const OBJECT_ID = /^[a-f0-9]{24}$/i;
/** Longest alt text of these cards. */
export const ALT_TEXT = 200;

/** The name the API gives a player whose account is gone. */
const NO_NAME = "Unknown";
const TAG = /<(\/?)([a-z][\w-]*)([^>]*)>/gi;
/** The spoiler and the emote of either formatter (`fm-` is the forum's). */
const SPOILER = /\sclass="(?:[^"]*\s)?(?:fm-)?spoiler(?:\s[^"]*)?"/;
const EMOTE = /\sclass="(?:[^"]*\s)?(?:fm-)?emote(?:\s[^"]*)?"/;
/** An icon's own size: under 64 pixels on both sides. */
const WIDTH = /\swidth="(\d+)"/;
const HEIGHT = /\sheight="(\d+)"/;
const ICON_SIZE = 64;
const SOURCE = /\ssrc="(https:\/\/[^"]+)"/;

/** The writer as a card names them; null when nobody knows who it was. */
export function personOf(
	author: { avatar: string; name: string } | null | undefined
): { avatar: string | null; name: string } | null {
	const name = plainPlayerName(author?.name);
	return name && name !== NO_NAME
		? { avatar: author?.avatar || null, name }
		: null;
}

/** An emote, or a picture its writer made as small as an icon. */
const isIcon = (attributes: string): boolean =>
	EMOTE.test(attributes) ||
	[WIDTH, HEIGHT].every(
		(size) => Number(size.exec(attributes)?.[1] ?? ICON_SIZE) < ICON_SIZE
	);

/** The spoiler a tag walk is in: its tag and how deep (0: in none). */
interface Spoiler {
	depth: number;
	tag: string;
}

/** Whether this tag opens a spoiler or is in one. */
function isHidden(
	spoiler: Spoiler,
	tag: string,
	closing: boolean,
	attributes: string
): boolean {
	if (spoiler.depth > 0) {
		if (tag === spoiler.tag) {
			spoiler.depth += closing ? -1 : 1;
		}
		return true;
	}
	if (closing || !SPOILER.test(attributes)) {
		return false;
	}
	spoiler.depth = 1;
	spoiler.tag = tag;
	return true;
}

/**
 * The first picture of a text's sanitized HTML, or null. Emotes and
 * icons do not count, and a picture in a spoiler never shows.
 */
export function firstPicture(html: string): string | null {
	const spoiler: Spoiler = { depth: 0, tag: "" };
	for (const [, closing, name, attributes = ""] of html.matchAll(TAG)) {
		const tag = (name ?? "").toLowerCase();
		if (
			isHidden(spoiler, tag, Boolean(closing), attributes) ||
			tag !== "img" ||
			isIcon(attributes)
		) {
			continue;
		}
		const source = SOURCE.exec(attributes)?.[1];
		if (source) {
			return decodeEntities(source);
		}
	}
	return null;
}

/** "12 Likes" as a figure of the card; none for zero or a missing count. */
export function countFact(
	n: number | undefined,
	one: string,
	many = `${one}s`
): NonNullable<DetailCardModel["facts"]> {
	return n ? [{ label: n === 1 ? one : many, value: formatCount(n) }] : [];
}

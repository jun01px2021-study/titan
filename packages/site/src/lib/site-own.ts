// A member's own design on the whole website (titantf/titan#1947). It is one
// more site theme (`data-site-theme="own"`, @hype/ui styles/site-themes/own.css)
// whose colours are not in a stylesheet but on <html>, made here from the
// design. The server puts them in the first bytes of a page (app/layout.tsx),
// LookSync when the design changes, and Titan Desktop at its start.
//
// They have names of their own. A colour token of the site, or `--day-*` of a
// profile theme, set on <html> would reach into other players' profiles.
import {
	SITE_FONT,
	themeFontFamily,
	themeFontHref,
} from "@hype/contracts/theme-lettering";
import type { ThemeLook } from "@hype/contracts/theme-look";
import { siteColours } from "@hype/contracts/theme-readable";

import type { OwnSiteStyle } from "./accent";

/**
 * How solid the page is over the scene, in percent. Less than a profile may
 * have: a whole website has small text on it, in colours of its own.
 */
const SHEET = { fallback: 90, max: 94, min: 85 } as const;
/** A card of the site is this much rounder than `--radius`, in pixels. */
const CARD_CORNERS = 4;
const MAX_CORNERS = 24;

function sheetOf(cards: ThemeLook["cards"]): number {
	if (!cards) {
		return SHEET.fallback;
	}
	return cards.page === 100
		? 100
		: Math.min(SHEET.max, Math.max(SHEET.min, cards.page));
}

/** The properties of a design on <html>, for light and for dark. */
export function ownSiteStyle({
	cards,
	day,
	fonts,
	night,
}: Pick<ThemeLook, "cards" | "day" | "fonts" | "night">): OwnSiteStyle {
	const sheet = sheetOf(cards);
	const style: OwnSiteStyle = { "--mine-sheet": `${sheet}%` };
	for (const [time, palette] of [
		["day", day],
		["night", night],
	] as const) {
		const colours = Object.entries(siteColours(palette, time, sheet));
		for (const [name, colour] of colours) {
			style[`--mine-${time}-${name.toLowerCase()}`] = colour;
		}
	}
	if (cards) {
		const corners = Math.min(MAX_CORNERS, cards.corners - CARD_CORNERS);
		style["--mine-radius"] = `${Math.max(0, corners)}px`;
		style["--mine-blur"] = `${cards.blur}px`;
	}
	for (const part of ["head", "text"] as const) {
		const font = fonts?.[part];
		if (font && font.id !== SITE_FONT) {
			style[`--mine-${part}-face`] = `"${themeFontFamily(font.id)}"`;
		}
	}
	return style;
}

/** The stylesheets with the fonts of a design on the website. */
export const ownSiteFonts = ({ fonts }: Pick<ThemeLook, "fonts">): string[] => [
	...new Set(
		[fonts?.head, fonts?.text].flatMap((font) =>
			font && font.id !== SITE_FONT ? [themeFontHref(font.id)] : []
		)
	),
];

// What the Fonts tab (#1835) does with a look: which font a part has, and a
// look with another one. No React, no DOM.
import {
	THEME_FONT_GROUPS,
	THEME_FONTS,
	type ThemeFontGroup,
	type ThemeFontItem,
} from "@hype/contracts/theme-fonts";
import {
	SITE_FONT,
	type ThemeFont,
	type ThemeFontPart,
	type ThemeFonts,
} from "@hype/contracts/theme-lettering";
import type { ThemeLook } from "@hype/contracts/theme-look";

/** Every hundred the site's own font can be, readable at any size. */
const SITE_WEIGHTS = [300, 400, 500, 600, 700, 800, 900] as const;

/** How the site itself sets a part. */
const SITE: Readonly<Record<ThemeFontPart, ThemeFont>> = {
	head: { id: SITE_FONT, size: 100, spacing: -2, weight: 700 },
	text: { id: SITE_FONT, size: 100, spacing: 0, weight: 400 },
};

export const fontOf = (look: ThemeLook, part: ThemeFontPart): ThemeFont =>
	look.fonts?.[part] ?? SITE[part];

const itemOf = (id: string): ThemeFontItem | undefined =>
	THEME_FONTS.find((font) => font.id === id);

export const weightsOf = (id: string): readonly number[] =>
	itemOf(id)?.weights ?? SITE_WEIGHTS;

export const groupOf = (id: string): ThemeFontGroup =>
	itemOf(id)?.group ?? THEME_FONT_GROUPS[0].id;

/** The weight of `id` nearest to `wanted`. */
const nearest = (id: string, wanted: number): number =>
	weightsOf(id).reduce((best, weight) =>
		Math.abs(weight - wanted) < Math.abs(best - wanted) ? weight : best
	);

/** The part in font `id`: in its usual weight, the size stays. */
export const withFont = (
	font: ThemeFont,
	part: ThemeFontPart,
	id: string
): ThemeFont => ({
	id,
	size: font.size,
	spacing: id === SITE_FONT ? SITE[part].spacing : 0,
	weight: nearest(id, SITE[part].weight),
});

/** The look with this font on `part`; the site's own way leaves no trace. */
export function putFont(
	look: ThemeLook,
	part: ThemeFontPart,
	font: ThemeFont
): ThemeLook {
	const { fonts, ...rest } = look;
	const worn: ThemeFonts = fonts ?? {};
	const { [part]: _old, ...others } = worn;
	const site = SITE[part];
	const plain =
		font.id === site.id &&
		font.size === site.size &&
		font.spacing === site.spacing &&
		font.weight === site.weight;
	const next = plain ? others : { ...others, [part]: font };
	return Object.keys(next).length > 0 ? { ...rest, fonts: next } : rest;
}

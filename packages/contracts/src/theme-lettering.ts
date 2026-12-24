// The fonts of a member's own profile theme (#1835): one for the name and the
// headings, one for the text, each with its size, weight and spacing. The list
// of fonts is in ./theme-fonts, for the designer and the API only; every page
// that draws a player reads this file.

/** The site's own font, only with another size, weight or spacing. */
export const SITE_FONT = "site";
export const FONT_ID_RE = /^[a-z0-9-]{1,24}$/;

export const THEME_FONT_PARTS = ["head", "text"] as const;
/** The name and the headings, or everything else. */
export type ThemeFontPart = (typeof THEME_FONT_PARTS)[number];

export interface ThemeFont {
	/** A font of ./theme-fonts, or SITE_FONT. */
	id: string;
	/** Percent of the size the site uses. */
	size: number;
	/** Space between letters, in hundredths of the letter size. */
	spacing: number;
	weight: number;
}
export type ThemeFonts = Partial<Record<ThemeFontPart, ThemeFont>>;

/** Least and most, so that a page always reads and never breaks. */
export const THEME_FONT_LIMITS = {
	head: { size: [80, 140], spacing: [-5, 20] },
	text: { size: [90, 115], spacing: [-2, 10] },
} as const;
export const THEME_FONT_WEIGHTS = [100, 900] as const;

/** The stylesheet with the letters of one font (apps/web/public). */
export const themeFontHref = (id: string): string => `/fonts/theme/${id}.css`;
/** The name that stylesheet gives the font. */
export const themeFontFamily = (id: string): string => `titan-${id}`;

const whole = (raw: unknown, [min, max]: readonly [number, number]) =>
	Number.isInteger(raw) && (raw as number) >= min && (raw as number) <= max;

function cleanFont(raw: unknown, part: ThemeFontPart): ThemeFont | undefined {
	const { id, size, spacing, weight } = (raw ?? {}) as Partial<ThemeFont>;
	const limits = THEME_FONT_LIMITS[part];
	return typeof id === "string" &&
		FONT_ID_RE.test(id) &&
		whole(size, limits.size) &&
		whole(spacing, limits.spacing) &&
		whole(weight, THEME_FONT_WEIGHTS)
		? ({ id, size, spacing, weight } as ThemeFont)
		: undefined;
}

/** Stored fonts cleaned to what can be drawn; undefined for the site's own. */
export function cleanFonts(raw: unknown): ThemeFonts | undefined {
	const { head: rawHead, text: rawText } = (raw ?? {}) as Record<
		string,
		unknown
	>;
	const head = cleanFont(rawHead, "head");
	const text = cleanFont(rawText, "text");
	return head || text
		? { ...(head && { head }), ...(text && { text }) }
		: undefined;
}

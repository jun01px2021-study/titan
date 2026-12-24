import type { ItemQuality } from "./items";

/**
 * Site themes (titantf/titan#1784): a theme changes the whole website for the
 * player who wears it, and nobody else. This is the one list of them. The
 * colours and the art are CSS, one file per theme in packages/ui
 * src/styles/site-themes; `id` is its `data-site-theme` on <html>.
 *
 * It is in the site's shell (lib/accent.ts reads the theme from the look
 * cookie), so it holds only what the shell needs. The items made from it are in
 * ./flair-site-themes, their words in ./flair-words.
 */
export interface SiteTheme {
	/** Something in its art moves (never in low performance mode). */
	animated: boolean;
	/** "full": colours and art, light and dark. "colours": its art is to come. */
	art: "colours" | "full";
	id: string;
	/**
	 * Players can wear it. Until then a cookie that names it does nothing, so
	 * no unfinished theme shows. Only a theme with its full art may launch.
	 */
	launched: boolean;
	name: string;
	quality: ItemQuality;
}

export const SITE_THEMES = [
	{
		animated: false,
		art: "full",
		id: "mann-co",
		launched: true,
		name: "Mann Co. Catalog",
		quality: "Rare",
	},
	{
		animated: false,
		art: "full",
		id: "drawing-board",
		launched: true,
		name: "Drawing Board",
		quality: "Rare",
	},
	{
		animated: true,
		art: "full",
		id: "scream-fortress",
		launched: true,
		name: "Scream Fortress",
		quality: "Epic",
	},
	{
		animated: true,
		art: "full",
		id: "australium",
		launched: true,
		name: "Australium",
		quality: "Legendary",
	},
	{
		animated: true,
		art: "full",
		id: "saturnrise",
		launched: true,
		name: "Saturnrise",
		quality: "Mythic",
	},
] as const satisfies readonly SiteTheme[];

export type SiteThemeId = (typeof SITE_THEMES)[number]["id"];

/**
 * The site theme a cookie, an account or `<html data-site-theme>` names; null
 * for none, an unknown one, and one that is not launched.
 */
export function parseSiteTheme(
	value: string | null | undefined,
	themes: readonly SiteTheme[] = SITE_THEMES
): SiteThemeId | null {
	const theme = themes.find(({ id }) => id === value);
	return theme?.launched ? (theme.id as SiteThemeId) : null;
}

/**
 * A Titan+ member's own design worn on the website (titantf/titan#1947): one
 * more site theme, never an item. Its colours are not in a stylesheet but on
 * <html>, made from the design (packages/site lib/site-own.ts).
 */
export const OWN_SITE_THEME = "own";

/** What can be on <html>: a theme of the list, or the member's own design. */
export type WornSiteThemeId = SiteThemeId | typeof OWN_SITE_THEME;

/** `parseSiteTheme` where a member's own design counts too. */
export const parseWornSiteTheme = (
	value: string | null | undefined
): WornSiteThemeId | null =>
	value === OWN_SITE_THEME ? OWN_SITE_THEME : parseSiteTheme(value);

const ITEM_PREFIX = "site-";

/**
 * What stands in the site theme slot while an own design is worn there; the
 * design itself is `siteOwn` next to it (./flair-catalog, FlairLoadout).
 */
export const OWN_SITE_THEME_ITEM = `${ITEM_PREFIX}${OWN_SITE_THEME}`;

/** The item of a theme: "site-mann-co". */
export const siteThemeItemId = (id: string): string => `${ITEM_PREFIX}${id}`;

/** The theme an item puts on the website; null for anything else. */
export const siteThemeOfItem = (
	itemId: string | null | undefined
): SiteThemeId | null =>
	itemId?.startsWith(ITEM_PREFIX)
		? parseSiteTheme(itemId.slice(ITEM_PREFIX.length))
		: null;

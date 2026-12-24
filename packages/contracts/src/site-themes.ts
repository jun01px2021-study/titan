import type { ItemQuality } from "./items";

/**
 * Site themes (titantf/titan#1784): a theme changes the whole website for the
 * player who wears it, and nobody else. This is the one list of them. The
 * colours and the art are CSS, one file per theme in packages/ui
 * src/styles/site-themes; `id` is its `data-site-theme` on <html>.
 *
 * It is in the site's shell (lib/accent.ts reads the theme from the look
 * cookie), so it holds only what the shell needs. Words for a shop page or an
 * item card belong with the item type.
 */
export interface SiteTheme {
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
		art: "full",
		id: "mann-co",
		launched: false,
		name: "Mann Co. Catalog",
		quality: "Rare",
	},
	{
		art: "full",
		id: "drawing-board",
		launched: false,
		name: "Drawing Board",
		quality: "Rare",
	},
	{
		art: "colours",
		id: "scream-fortress",
		launched: false,
		name: "Scream Fortress",
		quality: "Epic",
	},
	{
		art: "colours",
		id: "australium",
		launched: false,
		name: "Australium",
		quality: "Legendary",
	},
	{
		art: "colours",
		id: "saturnrise",
		launched: false,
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

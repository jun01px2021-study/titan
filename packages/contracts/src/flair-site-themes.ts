// Site themes as items (#1784): a theme from ./site-themes that players can
// wear is a flair item of the kind "siteTheme", so it is sold, traded, given
// away and worn like any other look. Only its wearer sees it: it changes the
// website, not the profile.
//
// The list is made from SITE_THEMES. A theme comes out by its `launched` there
// and its item id at the end of SITE_FLAIR_IDS (./site-flair-ids). Its words are in
// ./flair-words, its picture in apps/web/public/site-themes.
import { type FlairItem, flairItem } from "./flair-item";
import { SITE_THEMES, type SiteTheme, siteThemeItemId } from "./site-themes";

const ALL: readonly SiteTheme[] = SITE_THEMES;

/** The themes players can have, in the order the shop and the Loadout list them. */
export const SITE_THEME_FLAIR: readonly FlairItem[] = ALL.filter(
	({ launched }) => launched
).map(({ animated, id, name, quality }) =>
	flairItem("siteTheme", siteThemeItemId(id), name, null, { animated, quality })
);

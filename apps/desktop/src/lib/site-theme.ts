// The site theme the player wears (#1784, packages/contracts site-themes.ts) in
// this window too: the same `data-site-theme` on <html> and the same style
// sheet as the website. It is an item, so the account says which one is on;
// kept in this window's storage, like the theme, for the first paint
// (`public/theme-init.js`) and for a start without a network.
import {
	parseSiteTheme,
	type SiteThemeId,
	siteThemeOfItem,
} from "@hype/contracts/site-themes";
import { useEffect } from "react";

import { useAccount } from "./queries";
import type { Account } from "./types";

const STORAGE_KEY = "site-theme";

function apply(theme: SiteThemeId | null) {
	if (theme) {
		document.documentElement.setAttribute("data-site-theme", theme);
	} else {
		document.documentElement.removeAttribute("data-site-theme");
	}
}

/** Before the first render: only a theme this version knows stays. */
export function startSiteTheme() {
	try {
		apply(parseSiteTheme(localStorage.getItem(STORAGE_KEY)));
	} catch {
		apply(null);
	}
}

/**
 * The theme of an account: null signed out or without one, undefined while the
 * account is not known (loading, no network), when the last one stays.
 */
export const siteThemeOf = (
	account: Pick<Account, "flair"> | null | undefined
): SiteThemeId | null | undefined =>
	account === undefined
		? undefined
		: siteThemeOfItem(account?.flair?.siteTheme);

/** Mount once at the app root. */
export function useSiteTheme() {
	const theme = siteThemeOf(useAccount().data);
	useEffect(() => {
		if (theme === undefined) {
			return;
		}
		apply(theme);
		try {
			if (theme) {
				localStorage.setItem(STORAGE_KEY, theme);
			} else {
				localStorage.removeItem(STORAGE_KEY);
			}
		} catch {
			// Not saved (storage unavailable); still applied.
		}
	}, [theme]);
}

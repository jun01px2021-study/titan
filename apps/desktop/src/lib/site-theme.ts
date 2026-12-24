// The site theme the player wears (#1784, packages/contracts site-themes.ts) in
// this window too: the same `data-site-theme` on <html> and the same style
// sheet as the website. It is an item, so the account says which one is on;
// kept in this window's storage, like the theme, for the first paint
// (`public/theme-init.js`) and for a start without a network.
//
// A Titan+ member's own design (#1947) is one more: `own`, with its colours as
// `--mine-*` on <html>, kept and dropped together with it. Its scene and fonts
// are the website's only.
import {
	OWN_SITE_THEME,
	parseSiteTheme,
	siteThemeOfItem,
	type WornSiteThemeId,
} from "@hype/contracts/site-themes";
import { OWN_SITE_PREFIX, type OwnSiteStyle } from "@hype/site/lib/accent";
import { dressOwnSite } from "@hype/site/lib/dress-own-site";
import { ownSiteStyle } from "@hype/site/lib/site-own";
import { useEffect } from "react";

import { useAccount } from "./queries";
import type { Account } from "./types";

const STORAGE_KEY = "site-theme";
const OWN_KEY = "site-theme-own";

function apply(theme: WornSiteThemeId | null, own: OwnSiteStyle | null) {
	const root = document.documentElement;
	dressOwnSite(root, own);
	if (theme) {
		root.setAttribute("data-site-theme", theme);
	} else {
		root.removeAttribute("data-site-theme");
	}
}

/** The kept colours of an own design, null for anything else. */
export function readOwnStyle(kept: string | null): OwnSiteStyle | null {
	try {
		const found = Object.entries(JSON.parse(kept ?? "null") ?? {}).filter(
			(entry): entry is [string, string] =>
				entry[0].startsWith(OWN_SITE_PREFIX) && typeof entry[1] === "string"
		);
		return found.length > 0 ? Object.fromEntries(found) : null;
	} catch {
		return null;
	}
}

/** Before the first render: only a theme this version knows stays. */
export function startSiteTheme() {
	try {
		const kept = localStorage.getItem(STORAGE_KEY);
		const own =
			kept === OWN_SITE_THEME
				? readOwnStyle(localStorage.getItem(OWN_KEY))
				: null;
		apply(own ? OWN_SITE_THEME : parseSiteTheme(kept), own);
	} catch {
		apply(null, null);
	}
}

/**
 * The theme of an account: null signed out or without one, undefined while the
 * account is not known (loading, no network), when the last one stays.
 */
export const siteThemeOf = (
	account: Pick<Account, "flair"> | null | undefined
): WornSiteThemeId | null | undefined => {
	if (account === undefined) {
		return undefined;
	}
	return account?.flair?.siteOwn
		? OWN_SITE_THEME
		: siteThemeOfItem(account?.flair?.siteTheme);
};

/** Mount once at the app root. */
export function useSiteTheme() {
	const { data: account } = useAccount();
	const theme = siteThemeOf(account);
	const look = account?.flair?.siteOwn?.look;
	useEffect(() => {
		if (theme === undefined) {
			return;
		}
		const own = look ? ownSiteStyle(look) : null;
		apply(theme, own);
		try {
			if (theme) {
				localStorage.setItem(STORAGE_KEY, theme);
			} else {
				localStorage.removeItem(STORAGE_KEY);
			}
			if (own) {
				localStorage.setItem(OWN_KEY, JSON.stringify(own));
			} else {
				localStorage.removeItem(OWN_KEY);
			}
		} catch {
			// Not saved (storage unavailable); still applied.
		}
	}, [look, theme]);
}

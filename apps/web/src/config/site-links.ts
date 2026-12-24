import { RELEASES_URL } from "@hype/contracts/release-notes";

import { DOCS_URL, HELP_URL } from "@/components/core/docs-link";

import { ACCOUNT_MENU_HREFS } from "./account-menu";
import { navGroups } from "./nav";
import type { NavEntry, NavLink } from "./nav-types";

const allEntries = (): NavEntry[] => navGroups.flatMap((group) => group.items);

/** The catalog's entry or child page at `href`, as a plain link. */
export function findNavLink(href: string): NavLink | undefined {
	for (const item of allEntries()) {
		if (item.href === href) {
			return {
				adultOnly: item.adultOnly,
				auth: item.auth,
				external: Boolean(item.external),
				flag: item.flag,
				href: item.href,
				id: item.id,
				minRole: item.minRole,
				signedOut: item.signedOut,
				title: item.title,
			};
		}
	}
	for (const item of allEntries()) {
		const child = (item.children ?? []).find((c) => c.href === href);
		if (child) {
			return {
				adultOnly: child.adultOnly,
				auth: child.auth,
				external: false,
				flag: child.flag,
				href: child.href,
				id: child.id,
				minRole: child.minRole,
				signedOut: child.signedOut,
				title: child.title,
			};
		}
	}
	return undefined;
}

const resolve = (hrefs: readonly string[]): NavLink[] =>
	hrefs.flatMap((href) => {
		const link = findNavLink(href);
		return link ? [link] : [];
	});

/**
 * The links of the old site footer (help, news and the rules, by catalog
 * href). The site has no page footer since #759: each of them opens from the
 * account menu's submenus ("Explore" signed out) or the rail (the Community
 * tab, Downloads). The menu's foot holds only the build and the owner line
 * (#1054).
 */
export const SITE_FOOTER_COLUMNS: {
	hrefs: readonly string[];
	title: string;
}[] = [
	{
		hrefs: [HELP_URL, "/support", "/support/report", "/apply"],
		title: "Help",
	},
	{
		hrefs: [
			"/updates",
			RELEASES_URL,
			"/return-of-the-legends",
			"/events",
			"/weare",
			"/history",
			"/servers/sponsored",
			"/sponsorship",
			"/downloads",
		],
		title: "Titan",
	},
	{
		hrefs: ["/rules", "/terms", "/privacy", "/formatting", DOCS_URL],
		title: "Rules",
	},
];

/** Names that need their menu to make sense ("Privacy" sits under both settings and legal, "Arcade" under the arcade and the leaderboards): name them apart. */
const MENU_TITLES: Record<string, string> = {
	"/apply": "Join the staff",
	"/leaderboards/activity": "Activity ranks",
	"/leaderboards/arcade": "Arcade ranks",
	"/leaderboards/countries": "Country ranks",
	"/leaderboards/dodgeball": "Dodgeball ranks",
	"/leaderboards/seasons": "Season ranks",
	"/privacy": "Privacy policy",
	"/support": "Contact support",
	"/support/report": "Report a player",
	"/terms": "Terms of service",
	[HELP_URL]: "Help centre",
};

/**
 * The account menu's submenus (`ACCOUNT_MENU_HREFS` in nav.ts) as links. Each
 * link keeps the catalog's visibility rules: the menu filters them with
 * `isNavVisible`, so held-off sections and signed-in pages stay hidden.
 */
export const accountMenus: {
	id: (typeof ACCOUNT_MENU_HREFS)[number]["id"];
	links: NavLink[];
	title: string;
}[] = ACCOUNT_MENU_HREFS.map((menu) => ({
	id: menu.id,
	links: resolve(menu.hrefs).map((link) =>
		MENU_TITLES[link.href] ? { ...link, title: MENU_TITLES[link.href] } : link
	),
	title: menu.title,
}));

export const siteFooterColumns: { links: NavLink[]; title: string }[] =
	SITE_FOOTER_COLUMNS.map((column) => ({
		links: resolve(column.hrefs),
		title: column.title,
	}));

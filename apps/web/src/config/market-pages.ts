import type { MarketTab } from "@/components/market/browse/filters";

import type { NavChild } from "./nav-types";

export interface MarketPage extends NavChild {
	/** A tab of `/market` itself: the page switches to it in place. */
	tab?: MarketTab;
}

/**
 * The pages of the Market, in order (#1334): the one list behind the rows
 * under Market in the sidebar (main-tabs.ts) and the tabs on every page in it
 * (market-tabs.tsx). Add, rename or move a page here, never in one of them.
 */
export const MARKET_PAGES: readonly MarketPage[] = [
	{ href: "/market", tab: "listings", title: "Listings" },
	{
		auth: true,
		href: "/market/orders",
		keywords: ["buy orders", "sales"],
		title: "Your orders",
	},
	{
		href: "/market?tab=mysteryboxes",
		keywords: ["mystery box", "random item"],
		tab: "mysteryboxes",
		title: "Mystery boxes",
	},
	{
		href: "/market?tab=tf2",
		keywords: ["trade posts", "trading", "tf2 items", "wanted", "have"],
		tab: "tf2",
		title: "The Outpost",
	},
	{ href: "/drops", title: "Drops" },
	{ href: "/items", title: "Item Catalog" },
	{
		auth: true,
		href: "/market?tab=mine",
		keywords: ["my listings", "my sales"],
		tab: "mine",
		title: "My market",
	},
];

/** The ones below `/market` itself: its children in the page catalog. */
export const MARKET_CHILDREN: NavChild[] = MARKET_PAGES.filter(
	(page) => page.href !== "/market" && page.href.startsWith("/market")
).map(({ tab: _tab, ...page }) => page);

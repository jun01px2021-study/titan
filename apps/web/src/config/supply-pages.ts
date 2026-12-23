/**
 * The pages of the Supply Store (#1637), in the order of its tabs: the one
 * list behind the pages (app/(site)/supply), the tabs
 * (components/supply/supply-tabs.ts) and the redirects of the old
 * `/supply?tab=` links (lib/addresses/market.ts). `/supply/orders` is the
 * full list of a player's orders, a page among their purchases.
 */
export const SUPPLY_PAGES = {
	daily: {
		description:
			"Limited goods sold by Titan itself: a daily drop of rare items the shop never sells, and crates that arrive at their delivery time.",
		label: "Daily",
		path: "/supply",
		title: "Supply Store",
	},
	exclusives: {
		description:
			"The Supply Store's exclusive drops: goods limited by stock or by time, or sold nowhere else on titan.tf.",
		label: "Exclusives",
		path: "/supply/exclusives",
		title: "Exclusives · Supply Store",
	},
	stock: {
		description:
			"What the Supply Store always has: supply goods, EXP packs and gifts, with no stock count and no end date.",
		label: "Always in stock",
		path: "/supply/stock",
		title: "Always in stock · Supply Store",
	},
	orders: {
		description:
			"What you ordered in the Supply Store, and when each crate arrives.",
		label: "My orders",
		path: "/supply/my-orders",
		title: "My orders · Supply Store",
	},
} as const;

export type SupplyTab = keyof typeof SUPPLY_PAGES;

/** What `pageMetadata` takes for one of the pages. */
export const supplySeo = (tab: SupplyTab) => ({
	description: SUPPLY_PAGES[tab].description,
	// A player's own orders are not for search results.
	noindex: tab === "orders",
	path: SUPPLY_PAGES[tab].path,
	title: SUPPLY_PAGES[tab].title,
});

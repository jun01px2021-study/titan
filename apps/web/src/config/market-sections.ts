/**
 * The sections of the Market that switch in place (#1637), each with an
 * address, a title and a description of its own: the one list behind the
 * pages (app/(site)/market/(browse)), the tabs (market-tabs.tsx), the view's
 * link (components/market/browse/filters.ts) and the redirects of the old
 * `/market?tab=` links (lib/addresses/market.ts).
 */
export const MARKET_SECTIONS = {
	listings: {
		description:
			"Buy from other players, sell what you do not use, or trade item for item.",
		path: "/market",
		title: "Market",
	},
	mine: {
		description:
			"Your listings on the Market, the offers on them and what you sold.",
		path: "/market/mine",
		title: "My market",
	},
	mysteryboxes: {
		description:
			"Mystery boxes made by players: open one for a random item out of what is inside, or put your own items in a new box.",
		path: "/market/mystery-boxes",
		title: "Mystery boxes",
	},
} as const;

export type MarketSection = keyof typeof MARKET_SECTIONS;

/** The section an address belongs to, or null for any other page. */
export function marketSectionOf(pathname: string): MarketSection | null {
	const found = Object.entries(MARKET_SECTIONS).find(
		([, section]) => section.path === pathname
	);
	return found ? (found[0] as MarketSection) : null;
}

/** What `pageMetadata` takes for one of the sections. */
export const marketSeo = (section: MarketSection) => ({
	...MARKET_SECTIONS[section],
	// A player's own listings are not for search results.
	noindex: section === "mine",
});

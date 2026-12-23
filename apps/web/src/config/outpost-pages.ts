/**
 * The pages of the Outpost (#1637): the one list behind its lists and forms
 * (components/tf2/outpost), each page's title and description, and the
 * redirects of the old `/market?tab=tf2` links (lib/clean-addresses.ts). One
 * trade is `/outpost/<id>` (`outpostTradeHref`).
 */
export const OUTPOST_PAGES = {
	bookmarks: {
		description: "The trades you bookmarked on the Outpost.",
		path: "/outpost/bookmarks",
		title: "Bookmarked trades",
	},
	mine: {
		description: "Your own trades on the Outpost, open and closed.",
		path: "/outpost/mine",
		title: "My trades",
	},
	open: {
		description:
			"The Outpost on titan.tf: list, search and trade Titan and Team Fortress 2 items with other players.",
		path: "/outpost",
		title: "The Outpost",
	},
	post: {
		description: "Say what you have and what you want for it.",
		path: "/outpost/new",
		title: "Post a trade",
	},
} as const;

export type OutpostShow = keyof typeof OUTPOST_PAGES;

export const OUTPOST_HREF = OUTPOST_PAGES.open.path;

/** The page of one trade, for sharing and for the sign-in round trip. */
export const outpostTradeHref = (id: string) =>
	`${OUTPOST_HREF}/${id}` as const;

/** What `pageMetadata` takes for one of the pages. */
export const outpostSeo = (show: OutpostShow) => ({
	...OUTPOST_PAGES[show],
	// A player's own lists and forms are not for search results.
	noindex: show !== "open",
});

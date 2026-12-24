/**
 * The Bank's own pages (#1637, #1734): each one's address, title and
 * description. The tabs over them are the Bank's rows in the sidebar
 * (nav-groups-economy.ts), with Orders and Ledger. Old addresses lead here
 * from lib/addresses/account.ts.
 */
export const BANK_PAGES = {
	colouredGems: {
		description:
			"Earn red, blue, green and yellow gems by playing, then spend them on looks for your profile.",
		path: "/bank/coloured-gems",
		title: "Coloured gems",
	},
	exchange: {
		description:
			"Exchange gems, credits, Refined Metal and TF2 keys, or pay for Titan+ with keys.",
		path: "/bank/exchange",
		title: "Exchange",
	},
	overview: {
		description:
			"Your credits, gems, lucky coins and reward tickets in one place: exchange them, send to a friend and see where it all came from.",
		path: "/bank",
		title: "Bank",
	},
	withdraw: {
		description: "Take TF2 items out of the Bank for gems.",
		path: "/bank/withdraw",
		title: "Withdraw items",
	},
} as const;

export type BankTab = keyof typeof BANK_PAGES;

/** What `pageMetadata` takes for one of the pages. */
export const bankSeo = (tab: BankTab) => ({
	...BANK_PAGES[tab],
	// A player's own balance and forms are not for search results.
	noindex: tab !== "overview",
});

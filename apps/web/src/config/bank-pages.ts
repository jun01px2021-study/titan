/**
 * The pages of the Bank (#1637): the one list behind its tabs
 * (components/commerce/exchange-view.tsx), each page's title and description,
 * and the redirects of the old `/bank?tab=` links (lib/addresses/account.ts).
 */
export const BANK_PAGES = {
	convert: {
		description: "Convert your gems into credits.",
		path: "/bank/convert",
		title: "Convert gems",
	},
	expPacks: {
		description: "Buy EXP packs with gems.",
		path: "/bank/exp-packs",
		title: "EXP packs",
	},
	keys: {
		description:
			"Buy TF2 keys and Refined Metal by card, delivered in a Steam trade.",
		path: "/bank/keys",
		title: "Buy keys and refined",
	},
	overview: {
		description:
			"Your credits, gems and lucky coins in one place: convert gems, buy more, send to a friend and see where it all came from.",
		path: "/bank",
		title: "Bank",
	},
	trade: {
		description:
			"Pay in a Steam trade: Refined Metal for gems and credits, TF2 keys for Titan+.",
		path: "/bank/trade",
		title: "Pay by trade",
	},
	withdraw: {
		description: "Withdraw your gems as TF2 items or Refined Metal.",
		path: "/bank/withdraw",
		title: "Withdraw",
	},
} as const;

export type BankTab = keyof typeof BANK_PAGES;

/** What `pageMetadata` takes for one of the pages. */
export const bankSeo = (tab: BankTab) => ({
	...BANK_PAGES[tab],
	// A player's own balance and forms are not for search results.
	noindex: tab !== "overview",
});

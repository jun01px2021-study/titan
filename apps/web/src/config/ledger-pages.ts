/**
 * The pages of a player's own ledger (#1637): the one list behind its tabs,
 * each page's title and description, and the redirect of the old
 * `/bank/history?view=items` links (lib/addresses/account.ts).
 */
export const LEDGER_PAGES = {
	items: {
		description: "Every item you got, gave away, bought or sold.",
		path: "/bank/history/items",
		title: "Item ledger",
	},
	wallet: {
		description:
			"Every change to your XP, credits, gems, lucky coins and reward tickets.",
		path: "/bank/history",
		title: "Ledger",
	},
} as const;

/** Which rows a ledger page shows: currencies, or items. */
export type LedgerView = keyof typeof LEDGER_PAGES;

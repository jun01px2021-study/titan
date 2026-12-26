/**
 * The pages of the trade offers (#1637): the one list behind the pages
 * (app/(site)/trading/(offers)), the tabs and links between them
 * (components/market/trading-views.tsx) and the redirects of the old
 * `/trading?view=` links (lib/addresses/market.ts). A new offer is
 * `/trading/new`.
 */
export const TRADING_PAGES = {
	faq: {
		description:
			"How trade offers work: the secret key, sharing your trade URL and when an offer expires.",
		label: "FAQ",
		path: "/trading/faq",
		title: "Trading FAQ",
	},
	history: {
		description: "Your past trade offers: accepted, declined and expired.",
		label: "History",
		path: "/trading/history",
		title: "Trade history",
	},
	live: {
		description:
			"Trade live with another player: one table, and nothing moves until you both confirm.",
		label: "Live",
		path: "/trading/live",
		title: "Live trade",
	},
	received: {
		description: "Trade items, credits and gems with other players.",
		label: "Received",
		path: "/trading",
		title: "Trade",
	},
	sent: {
		description: "The trade offers you sent that wait for an answer.",
		label: "Sent",
		path: "/trading/sent",
		title: "Sent trade offers",
	},
	url: {
		description: "Your trade URL: share it so players can send you offers.",
		label: "Trade URL",
		path: "/trading/url",
		title: "Your trade URL",
	},
} as const;

export type TradingView = keyof typeof TRADING_PAGES;

/** The order the tabs stand in. "Live" shows while its flag is on (#535). */
export const TRADING_TABS: readonly TradingView[] = [
	"received",
	"sent",
	"live",
	"history",
	"url",
	"faq",
];

/** What `pageMetadata` takes for one of the pages: only its player sees it. */
export const tradingSeo = (view: TradingView) => ({
	description: TRADING_PAGES[view].description,
	noindex: true,
	path: TRADING_PAGES[view].path,
	title: TRADING_PAGES[view].title,
});

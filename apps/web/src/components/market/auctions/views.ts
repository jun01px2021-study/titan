/**
 * The auction house, page by page: every running auction and the viewer's two
 * lists, each with an address of its own. The one list behind the pages
 * (app/(site)/market/auctions) and the buttons between them. Plain module:
 * the server reads it too.
 */
import type { Route } from "next";

export const AUCTION_VIEWS = {
	all: {
		description:
			"Bid credits on items that are up for auction. A bid is held until someone outbids you, and a late bid adds time.",
		label: "All auctions",
		path: "/market/auctions",
		title: "Auctions · Market",
	},
	bids: {
		description:
			"The auctions you bid on: where you lead, where you were outbid and what you won.",
		label: "My bids",
		path: "/market/auctions/bids",
		title: "My bids · Market",
	},
	mine: {
		description: "The auctions you started and how they went.",
		label: "My auctions",
		path: "/market/auctions/mine",
		title: "My auctions · Market",
	},
} as const;

export type AuctionScope = keyof typeof AUCTION_VIEWS;

/** The order the buttons stand in. */
export const AUCTION_VIEW_LIST: readonly AuctionScope[] = [
	"all",
	"bids",
	"mine",
];

/** The auction house on the API. */
export const AUCTIONS_API = "/api/market/auctions";

/** The page of one auction. */
export const auctionHref = (id: string) => `/market/auctions/${id}` as Route;

/** Behind that address it opens the bid window (useHashPress). */
export const BID_HASH = "#bid";

/** What `pageMetadata` takes for one of the lists. */
export const auctionsSeo = (view: AuctionScope) => ({
	description: AUCTION_VIEWS[view].description,
	// Only its player sees the other two.
	noindex: view !== "all",
	path: AUCTION_VIEWS[view].path,
	title: AUCTION_VIEWS[view].title,
});

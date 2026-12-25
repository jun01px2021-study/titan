// The wallet history sentences of the market: listings, auctions, buy orders
// and bundles, all on the trading line of the profit panel. An auction of
// Titan itself (#244) is a purchase from the house, so it is not trading:
// nobody is paid the winning bid. Spread into
// LEDGER_REASONS (./ledger.ts). No imports: client components read them from
// there.
export const MARKET_LEDGER_REASONS = {
	"market.auction.bid": {
		group: "market",
		text: "Credits held for an auction bid",
		trading: true,
	},
	"market.auction.outbid": {
		group: "market",
		refund: true,
		text: "Outbid in an auction, credits returned",
		trading: true,
	},
	"market.auction.refund": {
		group: "market",
		refund: true,
		text: "Auction cancelled, bid returned",
		trading: true,
	},
	"market.auction.sold": {
		group: "market",
		text: "Sold an item in an auction",
		trading: true,
	},
	"market.buyorder.cancel": {
		group: "market",
		refund: true,
		text: "Buy order cancelled, credits returned",
		trading: true,
	},
	"market.buyorder.expire": {
		group: "market",
		refund: true,
		text: "Buy order expired, credits returned",
		trading: true,
	},
	"market.buyorder.fill": {
		group: "market",
		text: "Sold an item to a buy order",
		trading: true,
	},
	"market.buyorder.place": {
		group: "market",
		text: "Credits held for a buy order",
		trading: true,
	},
	"market.house-auction.bid": {
		group: "shop",
		text: "Credits held for a bid in a Titan auction",
	},
	"market.house-auction.outbid": {
		group: "shop",
		refund: true,
		text: "Outbid in a Titan auction, credits returned",
	},
	"market.house-auction.refund": {
		group: "shop",
		refund: true,
		text: "Titan auction cancelled, bid returned",
	},
	"market.listing.buy": {
		group: "market",
		out: "Bought an item on the market",
		text: "Sold an item on the market",
		trading: true,
	},
	"market.listing.trade": {
		group: "market",
		out: "Paid credits in an item trade on the market",
		text: "Received credits in an item trade on the market",
		trading: true,
	},
	"market.mysterybox.buy": {
		group: "market",
		out: "Bought a bundle",
		text: "Sold a bundle",
		trading: true,
	},
} as const;

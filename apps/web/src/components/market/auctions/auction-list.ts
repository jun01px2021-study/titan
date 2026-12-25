// Pure helpers of the auction lists: filter, sort, the viewer's own rows and
// the one-line note of a row. No clock of their own: `now` comes in.
import {
	feeOf,
	HOUR_MS,
	msLeft,
	msUntilStart,
	nextMinBid,
	payoutOf,
	type ViewerState,
	viewerState,
} from "@hype/contracts/auction-rules";
import { itemSearchMatcher, itemSearchText } from "@hype/contracts/item-search";
import { defineList, oneOf, word } from "@hype/ui/lib/list-memory";

import { formatCredits } from "@/lib/format";

import { FEE_PCT } from "./auction-copy";
import type { Auction } from "./types";

export const AUCTION_FILTERS = [
	{ label: "All", value: "all" },
	{ label: "Ending soon", value: "ending" },
	{ label: "No bids", value: "no-bids" },
	{ label: "Buyout", value: "buyout" },
] as const;
export type AuctionFilter = (typeof AUCTION_FILTERS)[number]["value"];

export const AUCTION_SORTS = [
	{ label: "Ending soon", value: "ending" },
	{ label: "Newest", value: "newest" },
	{ label: "Lowest price", value: "price-low" },
	{ label: "Highest price", value: "price-high" },
	{ label: "Most bids", value: "bids" },
] as const;
export type AuctionSort = (typeof AUCTION_SORTS)[number]["value"];

/** What the auction house keeps for the next visit (#1623). */
export const AUCTION_LIST = defineList<{
	quality: string;
	show: AuctionFilter;
	sort: AuctionSort;
}>("auctions", {
	quality: word(),
	show: oneOf(
		AUCTION_FILTERS.map(({ value }) => value),
		"all"
	),
	sort: oneOf(
		AUCTION_SORTS.map(({ value }) => value),
		"ending"
	),
});

/** The newer of two answers of the server: the page's own and the last poll. */
export const newest = <T extends { now: string }>(a: T, b: T): T =>
	Date.parse(a.now) >= Date.parse(b.now) ? a : b;

/**
 * Where the viewer stands, as shown. Between the last second and the server's
 * settlement nobody has won or sold anything yet, so it reads "Ended".
 */
export function shownState(a: Auction, now: number): ViewerState {
	return a.status === "active" && msLeft(a, now) <= 0
		? "over"
		: viewerState(a, now);
}

/** An auction of Titan itself (#244): no seller, no buyout. */
export const isHouse = (a: Auction): boolean => a.seller === null;

/** Running auctions first, then the ones that start next. */
const byStart = (a: Auction, b: Auction, now: number) =>
	msUntilStart(a, now) - msUntilStart(b, now);

/** "Ending soon" is the last hour. */
export const ENDING_SOON_MS = HOUR_MS;

/** What a bidder looks at: the leading bid, or the start price without one. */
export const priceOf = (a: Auction): number => a.currentBid ?? a.startPrice;

const ends = (a: Auction) => Date.parse(a.endsAt);

const MATCH: Record<AuctionFilter, (a: Auction, now: number) => boolean> = {
	all: () => true,
	buyout: (a) => a.buyout !== null,
	ending: (a, now) =>
		msUntilStart(a, now) === 0 && msLeft(a, now) <= ENDING_SOON_MS,
	"no-bids": (a) => a.bidCount === 0,
};

const ORDER: Record<
	AuctionSort,
	(a: Auction, b: Auction, now: number) => number
> = {
	bids: (a, b) => b.bidCount - a.bidCount || ends(a) - ends(b),
	ending: (a, b, now) => byStart(a, b, now) || ends(a) - ends(b),
	newest: (a, b, now) =>
		byStart(a, b, now) || Date.parse(b.startedAt) - Date.parse(a.startedAt),
	"price-high": (a, b) => priceOf(b) - priceOf(a) || ends(a) - ends(b),
	"price-low": (a, b) => priceOf(a) - priceOf(b) || ends(a) - ends(b),
};

/** The running and upcoming auctions that match, in the picked order. */
export function browseAuctions(
	auctions: Auction[],
	{
		search = "",
		filter = "all",
		quality = "",
		sort = "ending",
	}: {
		search?: string;
		filter?: AuctionFilter;
		/** Quality name, or "" for every quality. */
		quality?: string;
		sort?: AuctionSort;
	},
	now: number
): Auction[] {
	const found = itemSearchMatcher(search);
	return auctions
		.filter(
			(a) =>
				msLeft(a, now) > 0 &&
				MATCH[filter](a, now) &&
				(quality === "" || a.item.quality === quality) &&
				found(itemSearchText(a.item))
		)
		.sort((a, b) => ORDER[sort](a, b, now));
}

/** Running auctions first, soonest end on top; then ended, newest first. */
function byUrgency(now: number) {
	return (a: Auction, b: Auction) => {
		const [leftA, leftB] = [msLeft(a, now), msLeft(b, now)];
		if (leftA > 0 && leftB > 0) {
			return leftA - leftB;
		}
		if (leftA > 0 || leftB > 0) {
			return leftA > 0 ? -1 : 1;
		}
		return ends(b) - ends(a);
	};
}

/** Auctions the viewer has bid on. */
export const myBids = (auctions: Auction[], now: number): Auction[] =>
	auctions
		.filter((a) => a.viewer && !a.viewer.isSeller && a.viewer.myBid !== null)
		.sort(byUrgency(now));

/** Auctions the viewer started; what staff put up for Titan is not theirs. */
export const myAuctions = (auctions: Auction[], now: number): Auction[] =>
	auctions
		.filter((a) => a.viewer?.isSeller && !isHouse(a))
		.sort(byUrgency(now));

/** Bids that need the viewer: outbid on an auction that still runs. */
export const outbidCount = (auctions: Auction[], now: number): number =>
	auctions.filter((a) => viewerState(a, now) === "outbid").length;

/** An amount with its unit, so `CurrencyText` draws it with the coin. */
const money = (cents: number) => formatCredits(cents, { unit: true });

/** Shown after the end until the server has settled the auction. */
const SETTLING = "Time is up. The result follows in a moment.";

/** "You get $9.50 credits", with "after the fee" while the market has one. */
const payout = (verb: "get" | "got", price: number) =>
	`You ${verb} ${money(payoutOf(price))}${FEE_PCT > 0 ? " after the fee" : ""}`;

function cancelledNote(a: Auction): string {
	if (a.viewer?.isSeller || !a.viewer?.myBid) {
		return "Cancelled. The item is back in your inventory";
	}
	return `Cancelled. Your bid of ${money(a.viewer.myBid)} came back`;
}

/** One line under the item name in "My bids" and "My auctions". */
export function rowNote(a: Auction, state: ViewerState): string {
	const mine = money(a.viewer?.myBid ?? 0);
	const price = money(priceOf(a));
	switch (state) {
		case "leading":
			return `Your bid of ${mine} is held`;
		case "outbid":
			return `Your ${mine} came back. Next bid from ${money(nextMinBid(a))}`;
		case "won":
			return `You paid ${price}. The item is in your inventory`;
		case "lost":
			return `Went for ${price}. Your last bid was ${mine}`;
		case "seller":
			return a.currentBid === null
				? `No bids yet. Starts at ${price}`
				: `Leading bid ${price}. ${payout("get", a.currentBid)}`;
		case "sold":
			return `Sold for ${price}. ${payout("got", priceOf(a))}`;
		case "unsold":
			return "No bids. The item is back in your inventory, no fee";
		case "cancelled":
			return cancelledNote(a);
		case "over":
			return a.status === "active" ? SETTLING : `Ended at ${price}`;
		default:
			return a.currentBid === null ? `Starts at ${price}` : `Now ${price}`;
	}
}

/** Auctions of Titan: nobody gets the item back, and no player is paid. */
function houseResult(a: Auction, state: ViewerState): string | null {
	if (state === "cancelled") {
		return a.currentBid === null
			? "This auction was cancelled before anyone bid."
			: "This auction was called off. The leading bid went back to its bidder.";
	}
	if (a.currentBid === null) {
		return "This auction ended without bids.";
	}
	return state === "sold"
		? `${a.winner?.name ?? `Bidder ${a.leader ?? 1}`} won with ${money(a.currentBid)}. Titan keeps the credits.`
		: null;
}

/** What happened to the item and the credits, once the auction is over. */
export function resultText(auction: Auction, state: ViewerState): string {
	const bid = auction.currentBid;
	if (auction.status === "active") {
		return SETTLING;
	}
	const house = isHouse(auction) ? houseResult(auction, state) : null;
	if (house) {
		return house;
	}
	const winner = auction.winner?.name ?? `Bidder ${auction.leader ?? 1}`;
	if (state === "cancelled") {
		return bid === null
			? "This auction was cancelled before anyone bid. The item went back to the seller."
			: "This auction was called off. The leading bid went back to its bidder and the item to the seller.";
	}
	if (bid === null) {
		return state === "unsold"
			? "Nobody bid. The item is back in your inventory, the shelf is free and there was no fee."
			: "This auction ended without bids. The item went back to the seller.";
	}
	const price = money(bid);
	switch (state) {
		case "won":
			return `You won with ${price}. It was paid from your held credits and the item is in your inventory.`;
		case "lost":
			return `${winner} won with ${price}. Your last bid of ${money(auction.viewer?.myBid ?? 0)} came back when you were outbid.`;
		case "sold":
			return `Sold to ${winner} for ${price}. You got ${money(payoutOf(bid))}${FEE_PCT > 0 ? ` after the ${FEE_PCT}% fee of ${money(feeOf(bid))}` : ""}.`;
		default:
			return `${winner} won with ${price}.`;
	}
}

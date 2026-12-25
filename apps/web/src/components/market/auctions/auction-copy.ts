// The words of the auction page and its forms, as pure functions of the
// auction and the numbers, so they can be tested and the server render and
// the browser print the same thing.
import {
	AUCTION_RULES,
	type AuctionPhase,
	type BidProblem,
	minIncrement,
	type StartProblem,
	type ViewerState,
} from "@hype/contracts/auction-rules";
import { MARKET_FEE_BPS } from "@hype/contracts/market-exchange-limits";

import { countLabel, formatCredits } from "@/lib/format";

import type { Auction } from "./types";

/** The market's fee in percent. At 0 no text or drawing names a fee. */
export const FEE_PCT = Number(MARKET_FEE_BPS) / 100;

/** The label over the leading bid once nobody can bid any more. */
function endedLabel(auction: Auction, state: ViewerState): string {
	if (auction.status === "active") {
		return "Highest bid";
	}
	if (auction.status === "cancelled") {
		return "Last bid";
	}
	return state === "sold" ? "Sold for" : "Winning bid";
}

/** The words around the big price for each stage of the auction. */
export function bidCopy(
	auction: Auction,
	state: ViewerState,
	phase: AuctionPhase
): { label: string; note: string } {
	if (auction.currentBid === null) {
		return {
			label: "Starting price",
			note: phase === "ended" ? "No bids" : "No bids yet",
		};
	}
	const bids = countLabel(auction.bidCount, "bid");
	const who = auction.viewer?.leading ? "you" : `Bidder ${auction.leader ?? 1}`;
	if (phase === "ended") {
		return {
			label: endedLabel(auction, state),
			// Only a settled sale has a winner.
			note: auction.status === "sold" ? `${bids}, ${who} won` : bids,
		};
	}
	return {
		label: "Current bid",
		note: `${bids}, ${who} ${who === "you" ? "lead" : "leads"}`,
	};
}

/** Why a bid cannot be placed, under the amount field. */
export function bidProblemText(
	problem: BidProblem,
	numbers: { credits: number; hold: number; min: number }
): string {
	switch (problem) {
		case "early":
			return "This auction has not started yet.";
		case "ended":
			return "This auction has ended.";
		case "own":
			return "You cannot bid on your own auction.";
		case "invalid":
			return "Enter a bid in dollars, like 12.50.";
		case "low":
			return `Bid ${formatCredits(numbers.min, { unit: true })} or more.`;
		default:
			return `You have ${formatCredits(numbers.credits, { unit: true })}. This bid needs ${formatCredits(numbers.hold, { unit: true })}.`;
	}
}

/** Why an auction cannot start, under the field that is wrong. */
export function startProblemText(
	problem: StartProblem,
	start: number | null,
	cap: number | null
): string {
	switch (problem) {
		case "start-low":
			return `Enter a start price of ${formatCredits(AUCTION_RULES.minStartCents, { unit: true })} or more.`;
		case "buyout-low":
			return `The buyout has to be ${formatCredits((start ?? 0) + minIncrement(start ?? 0), { unit: true })} or more: one bid above the start price.`;
		default:
			return `This item can go for ${formatCredits(cap ?? 0, { unit: true })} at most.`;
	}
}

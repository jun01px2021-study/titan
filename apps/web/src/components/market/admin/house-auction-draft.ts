// The form for a new auction of Titan (#244), as pure functions: what is wrong
// with it, what it sends, and the word for a row in the list below it.
import {
	type AuctionStatus,
	auctionPhase,
	toCents,
} from "@hype/contracts/auction-rules";
import type {
	CreateHouseAuctionBody,
	StaffAuction,
} from "@hype/contracts/auctions";
import {
	HOUSE_AUCTION_RULES,
	HOUSE_AUCTION_TIME_TEXT,
	type HouseAuctionProblem,
	houseAuctionProblems,
} from "@hype/contracts/house-auction-rules";

import type { Tone } from "@/components/admin/kit/status-pill";
import { formatCredits } from "@/lib/format";

export interface HouseAuctionDraft {
	/** ISO date, or null while the field is empty. */
	endsAt: string | null;
	itemId: string | null;
	/** Dollars as typed. */
	startPrice: string;
	/** ISO date, null while the field is empty, or "now". */
	startsAt: string | "now" | null;
}

function problemText(problem: HouseAuctionProblem | null): string | null {
	switch (problem) {
		case null:
			return null;
		case "price-low":
			return `Enter a starting bid of ${formatCredits(HOUSE_AUCTION_RULES.minStartCents, { unit: true })} or more.`;
		case "price-high":
			return `The starting bid is ${formatCredits(HOUSE_AUCTION_RULES.maxStartCents, { unit: true })} at most.`;
		default:
			return HOUSE_AUCTION_TIME_TEXT[problem];
	}
}

const toMs = (iso: string | null) => (iso === null ? null : Date.parse(iso));

/** The message under each field, null where it is fine. */
export function houseDraftErrors(
	draft: HouseAuctionDraft,
	now: number
): Record<keyof HouseAuctionDraft, string | null> {
	const problems = houseAuctionProblems(
		{
			endsAt: toMs(draft.endsAt),
			startPrice: toCents(draft.startPrice),
			startsAt: draft.startsAt === "now" ? "now" : toMs(draft.startsAt),
		},
		now
	);
	return {
		endsAt: problemText(problems.endsAt),
		itemId: draft.itemId ? null : "Pick an item to auction.",
		startPrice: problemText(problems.startPrice),
		startsAt: problemText(problems.startsAt),
	};
}

/** What the form sends; null while the item, the start or the end is missing. */
export function houseDraftBody({
	endsAt,
	itemId,
	startPrice,
	startsAt,
}: HouseAuctionDraft): CreateHouseAuctionBody | null {
	if (!(endsAt && itemId && startsAt)) {
		return null;
	}
	return {
		endsAt,
		itemId,
		startPrice: startPrice.trim(),
		startsAt: startsAt === "now" ? null : startsAt,
	};
}

const ENDED: Record<
	Exclude<AuctionStatus, "active">,
	{ label: string; tone: Tone }
> = {
	cancelled: { label: "Cancelled", tone: "neutral" },
	sold: { label: "Sold", tone: "good" },
	unsold: { label: "No bids", tone: "neutral" },
};

/** Where an auction stands, for its pill in the list. */
export function houseAuctionState(
	auction: Pick<StaffAuction, "endsAt" | "startedAt" | "status">,
	now: number
): { label: string; tone: Tone } {
	if (auction.status !== "active") {
		return ENDED[auction.status];
	}
	const phase = auctionPhase(auction, now);
	if (phase === "upcoming") {
		return { label: "Planned", tone: "wait" };
	}
	// Time is up and the job that ends auctions has not been by yet.
	return phase === "ended"
		? { label: "Ending", tone: "wait" }
		: { label: "Running", tone: "accent" };
}

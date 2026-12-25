// The rules of an auction of Titan itself (#244): staff pick the item, the
// start, the end and the starting bid. The numbers for player auctions
// (./auction-rules.ts: the 10 cent start, the four durations, the price cap)
// do not apply here. The server and the staff form read the same checks. No
// zod: client code imports this file.
import { DAY_MS, MINUTE_MS } from "./auction-rules";

export const HOUSE_AUCTION_RULES = {
	/** From the start to the end. */
	maxDurationMs: 30 * DAY_MS,
	/** How far ahead the start can lie. */
	maxLeadMs: 90 * DAY_MS,
	maxStartCents: 10_000_000,
	minDurationMs: 10 * MINUTE_MS,
	minStartCents: 1,
	/** A start this much in the past is "now": the form was open a while. */
	startGraceMs: 5 * MINUTE_MS,
} as const;

export type HouseAuctionProblem =
	| "end-invalid"
	| "end-late"
	| "end-soon"
	| "price-high"
	| "price-low"
	| "start-invalid"
	| "start-late"
	| "start-past";

export interface HouseAuctionTimes {
	/** Epoch ms; NaN or null when it is not a time. */
	endsAt: number | null;
	/** Epoch ms, or "now" to start at once. */
	startsAt: number | "now" | null;
}

const isTime = (value: number | null): value is number =>
	value !== null && Number.isFinite(value);

/** When it starts taking bids; null when the start is not a time. */
export function houseAuctionStart(
	startsAt: HouseAuctionTimes["startsAt"],
	now: number
): number | null {
	if (startsAt === "now") {
		return now;
	}
	return isTime(startsAt) ? Math.max(startsAt, now) : null;
}

function startProblem(
	startsAt: HouseAuctionTimes["startsAt"],
	now: number
): HouseAuctionProblem | null {
	if (startsAt === "now") {
		return null;
	}
	if (!isTime(startsAt)) {
		return "start-invalid";
	}
	if (startsAt < now - HOUSE_AUCTION_RULES.startGraceMs) {
		return "start-past";
	}
	return startsAt > now + HOUSE_AUCTION_RULES.maxLeadMs ? "start-late" : null;
}

function endProblem(
	{ endsAt, startsAt }: HouseAuctionTimes,
	now: number
): HouseAuctionProblem | null {
	if (!isTime(endsAt)) {
		return "end-invalid";
	}
	// Without a start the end is checked against now, so both can show.
	const runs = endsAt - (houseAuctionStart(startsAt, now) ?? now);
	if (runs < HOUSE_AUCTION_RULES.minDurationMs) {
		return "end-soon";
	}
	return runs > HOUSE_AUCTION_RULES.maxDurationMs ? "end-late" : null;
}

function priceProblem(startPrice: number | null): HouseAuctionProblem | null {
	if (startPrice === null || startPrice < HOUSE_AUCTION_RULES.minStartCents) {
		return "price-low";
	}
	return startPrice > HOUSE_AUCTION_RULES.maxStartCents ? "price-high" : null;
}

/** What is wrong with a new Titan auction, per field; null when it is fine. */
export function houseAuctionProblems(
	input: HouseAuctionTimes & {
		/** Integer cents. */
		startPrice: number | null;
	},
	now: number
): Record<"endsAt" | "startPrice" | "startsAt", HouseAuctionProblem | null> {
	return {
		endsAt: endProblem(input, now),
		startPrice: priceProblem(input.startPrice),
		startsAt: startProblem(input.startsAt, now),
	};
}

/** The three times as sentences, for the server and the form. */
export const HOUSE_AUCTION_TIME_TEXT = {
	"end-invalid": "Pick when the auction ends.",
	"end-late": "The auction runs 30 days at most.",
	"end-soon": "The auction has to run for 10 minutes at least.",
	"start-invalid": "Pick when the auction starts.",
	"start-late": "The start is 90 days ahead at most.",
	"start-past": "The start is in the past.",
} as const satisfies Partial<Record<HouseAuctionProblem, string>>;

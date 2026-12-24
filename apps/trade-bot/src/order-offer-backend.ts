// What the bot's own offers for orders need from the backend (faked in tests,
// served by ./backend).
import type { BotItem } from "./validator";

/**
 * One order the player pays with items: this many of this kind, from this
 * account. It has no word for an item of ours, so nothing can ask for one.
 */
export interface OrderOfferOrder {
	count: number;
	/** No new offer after this moment. */
	expiresAt: string;
	give: BotItem;
	/** Text of the offer (holds the order code); also how it is found again after a crash. */
	message: string;
	orderId: string;
	/** When the player ordered: no offer for it can be older. */
	since: string;
	steamId: string;
}

/** An order the bot has just taken: send its offer. */
export interface OrderOfferJob extends OrderOfferOrder {
	/** Access token of the player's trade link. */
	token: string;
}

/** An order whose offer is not finished yet. */
export interface OpenOrderOffer extends OrderOfferOrder {
	/** The order needs it no more: take it back. */
	cancel: boolean;
	/** When the bot took it, or asked "ready" right before the send. */
	claimedAt: string;
	state: "sending" | "sent";
	tradeOfferId: string | null;
}

/**
 * claimed = it pays the order; wait = another offer holds the order; extra =
 * the order was already paid; released = Steam undid this trade.
 */
export type SentOfferClaim = "claimed" | "extra" | "released" | "wait";

/** An order the player paid by accepting our offer. */
export interface PaidOrder {
	count: number;
	give: BotItem;
	orderId: string;
	tradeOfferId: string;
}

interface OfferRef {
	orderId: string;
	tradeOfferId: string;
}

export interface OrderOfferBackend {
	/** The next order that wants an offer; each is handed out once. */
	claimOrderOffer: () => Promise<OrderOfferJob | null>;
	openOrderOffers: () => Promise<OpenOrderOffer[]>;
	/** The player accepted the offer. */
	orderOfferAccepted: (input: OfferRef) => Promise<SentOfferClaim>;
	/** The order this offer was sent for, or null. */
	orderOfferKnown: (tradeOfferId: string) => Promise<string | null>;
	/** The order with this code when it is this player's, also a closed one; or null. */
	orderOfferMatch: (input: {
		code: string;
		partner: string;
	}) => Promise<string | null>;
	/** Still wanted? Asked right before the send; `claimedAt` starts again here. */
	orderOfferReady: (orderId: string) => Promise<boolean>;
	/** The offer is on Steam. false = the order has another one: take it back. */
	orderOfferSent: (input: OfferRef) => Promise<boolean>;
	/** No offer was made (no number), or it is gone without a payment. */
	releaseOrderOffer: (input: {
		orderId: string;
		reason: string;
		tradeOfferId?: string;
	}) => Promise<void>;
}

// The auction house (/api/market/auctions): request and response shapes shared
// by the server and the web app. Behind the flag `auctions` (what players put
// up) and `houseAuctions` (Titan's own). The numbers and the maths are in
// ./auction-rules.ts (no zod, client code imports that file).
//
// Money: credits are integer cents in every response; request bodies take
// dollar amounts as typed, like listing prices. Dates are ISO strings.
//
// Titan's own auctions (#244) are the same auctions without a seller: staff
// put them up at /api/admin/auctions, with a start that can lie ahead.
import { z } from "zod";

import { AUCTION_STATUSES } from "./auction-rules";
import {
	dollarAmountSchema,
	marketItemSchema,
	marketUserSchema,
} from "./market";

const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;

/** Running auctions one list answer holds, the ones that end first. */
export const AUCTION_LIST_LIMIT = 300;
/** Auctions of the viewer (started or bid on) one list answer holds. */
export const AUCTION_OWN_LIMIT = 100;
/** Days an ended auction stays in the viewer's own lists. */
export const AUCTION_OWN_DAYS = 30;
/** Titan auctions that have not started yet one list answer holds. */
export const AUCTION_UPCOMING_LIMIT = 50;
/** Titan auctions the staff page shows, the newest start first. */
export const STAFF_AUCTIONS_LIMIT = 100;
/** Bids an auction page shows, the newest ones. */
export const AUCTION_BIDS_LIMIT = 200;

/* -------------------------------- requests -------------------------------- */

export const startAuctionSchema = z.object({
	/** "Buy now" price in dollars; "" for none. */
	buyout: dollarAmountSchema.default(""),
	/** One of `AUCTION_RULES.durations`. */
	durationMs: z.number().int().positive(),
	inventoryItemId: z.string().regex(OBJECT_ID_RE, "Invalid id"),
	startPrice: dollarAmountSchema,
});
export type StartAuctionBody = z.input<typeof startAuctionSchema>;

export const placeBidSchema = z.object({ amount: dollarAmountSchema });
export type PlaceBidBody = z.input<typeof placeBidSchema>;

/** `POST /api/admin/auctions`: an auction of Titan itself. */
export const createHouseAuctionSchema = z.object({
	endsAt: z.iso.datetime(),
	/** The catalogue item the winner gets. */
	itemId: z.string().regex(OBJECT_ID_RE, "Invalid id"),
	startPrice: dollarAmountSchema,
	/** Null starts it at once. */
	startsAt: z.iso.datetime().nullable(),
});
export type CreateHouseAuctionBody = z.input<typeof createHouseAuctionSchema>;

/* -------------------------------- responses ------------------------------- */

/** What the signed-in viewer has to do with one auction. */
export const auctionStakeSchema = z.object({
	/** The viewer put it up, and so cannot bid (staff: for Titan). */
	isSeller: z.boolean(),
	leading: z.boolean(),
	/** The viewer's highest bid here. Held only while `leading`. */
	myBid: z.number().int().nullable(),
});

/** One auction as a card, a row or the head of its page. */
export const auctionSchema = z.object({
	bidCount: z.number().int(),
	/** Different players who have bid. */
	bidderCount: z.number().int(),
	/** "Buy now" price, or null. Never above `cap`. */
	buyout: z.number().int().nullable(),
	/** The item's price cap when the auction started: no bid goes above it. */
	cap: z.number().int().nullable(),
	/** The leading bid, or null while nobody has bid. */
	currentBid: z.number().int().nullable(),
	/** The current end, late-bid extensions included. */
	endsAt: z.string(),
	/** Times a late bid moved the end. */
	extensions: z.number().int(),
	id: z.string(),
	item: marketItemSchema,
	/** Number of the leading bidder in this auction (names stay hidden). */
	leader: z.number().int().nullable(),
	/** Median sale price of the item in the last 24 hours (auction page only). */
	marketMedian: z.number().nullable().optional(),
	/** Null for an auction of Titan itself. */
	seller: marketUserSchema.nullable(),
	/** The start. A Titan auction can start later and takes no bids until then. */
	startedAt: z.string(),
	startPrice: z.number().int(),
	status: z.enum(AUCTION_STATUSES),
	/** The viewer's part in it; null when signed out. */
	viewer: auctionStakeSchema.nullable(),
	/** The winner, after a sale. Only sent to the seller and to the winner. */
	winner: marketUserSchema.nullable().optional(),
});
export type Auction = z.infer<typeof auctionSchema>;

/** One bid of the history, newest first. No user id, no name. */
export const auctionBidSchema = z.object({
	amount: z.number().int(),
	at: z.string(),
	/** Number of the bidder in this auction, from 1, by first bid. */
	bidder: z.number().int(),
	/** This bid moved the end of the auction to this time. */
	extendedTo: z.string().nullable().optional(),
	id: z.string(),
	/** The viewer placed it. */
	mine: z.boolean(),
});
export type AuctionBid = z.infer<typeof auctionBidSchema>;

export const auctionDetailSchema = auctionSchema.extend({
	/** The newest `AUCTION_BIDS_LIMIT` bids. */
	bids: z.array(auctionBidSchema),
	/** The server's clock, for the countdown. */
	now: z.string(),
});
export type AuctionDetail = z.infer<typeof auctionDetailSchema>;

/**
 * Running auctions, the Titan auctions that start next, and the viewer's own
 * of the last `AUCTION_OWN_DAYS`.
 */
export const auctionListSchema = z.object({
	auctions: z.array(auctionSchema),
	/** The server's clock, for the countdowns. */
	now: z.string(),
	/**
	 * All running auctions, also those past `AUCTION_LIST_LIMIT`. One that has
	 * not started is not counted.
	 */
	running: z.number().int(),
});
export type AuctionList = z.infer<typeof auctionListSchema>;

/** One Titan auction on the staff page. */
export const staffAuctionSchema = auctionSchema.extend({
	/** The staff member who put it up. */
	createdBy: marketUserSchema,
	/** The winner, after a sale. */
	winner: marketUserSchema.nullable(),
});
export type StaffAuction = z.infer<typeof staffAuctionSchema>;

/** `GET /api/admin/auctions`: the newest start first. */
export const staffAuctionListSchema = z.object({
	auctions: z.array(staffAuctionSchema),
	/** The server's clock, for the states. */
	now: z.string(),
});
export type StaffAuctionList = z.infer<typeof staffAuctionListSchema>;

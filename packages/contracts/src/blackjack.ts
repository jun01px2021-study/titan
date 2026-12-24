/**
 * Blackjack (#848) wire contracts (`/api/casino/blackjack/*`). One shared
 * round per table against the dealer, played with Lucky Coins only. The rules,
 * the payouts and the limits are in ./blackjack-rules.
 *
 * While a round runs, `dealer` holds the open card alone and nothing says that
 * the other card is known: it comes with the last move of the round.
 */
import { z } from "zod";

import {
	BLACKJACK_PLAYS,
	BLACKJACK_SEATS,
	BLACKJACK_TABLES,
} from "./blackjack-rules";

export const blackjackTableSchema = z.enum(BLACKJACK_TABLES);

export const blackjackTableQuerySchema = z.object({
	table: blackjackTableSchema.default("scrap"),
});

/* -------------------------------- requests -------------------------------- */

/** The round the player was shown: a later one is never bet on by mistake. */
const roundNumber = z.number().int().min(1);

/** The limits of the table are checked by the service, on the whole bet. */
export const placeBlackjackBetSchema = z.strictObject({
	coins: z.number().int().min(1).max(1_000_000),
	round: roundNumber,
	table: blackjackTableSchema,
});
export type PlaceBlackjackBetInput = z.infer<typeof placeBlackjackBetSchema>;

export const BLACKJACK_MOVES = [
	...BLACKJACK_PLAYS,
	"insurance",
	"no-insurance",
] as const;
export type BlackjackMove = (typeof BLACKJACK_MOVES)[number];

export const blackjackMoveSchema = z.strictObject({
	move: z.enum(BLACKJACK_MOVES),
	round: roundNumber,
	/** `round.step` the player was shown: one decision is never made twice. */
	step: z.number().int().min(0),
	table: blackjackTableSchema,
});
export type BlackjackMoveInput = z.infer<typeof blackjackMoveSchema>;

/* -------------------------------- responses ------------------------------- */

const playerSchema = z.object({
	avatar: z.string(),
	id: z.string(),
	name: z.string(),
	nameColor: z.string(),
	steamId: z.string(),
});

export const blackjackPhaseSchema = z.enum(["betting", "insurance", "playing"]);
export type BlackjackPhase = z.infer<typeof blackjackPhaseSchema>;

export const blackjackStatusSchema = z.enum(["open", "settled", "refunded"]);

const cardsSchema = z.array(z.string());

export const blackjackHandSchema = z.object({
	cards: cardsSchema,
	coins: z.number(),
	done: z.boolean(),
	doubled: z.boolean(),
	/** What the hand gave back, the coins put in included. */
	payout: z.number(),
	/** Null while the round is open. */
	result: z.enum(["blackjack", "bust", "lose", "push", "win"]).nullable(),
});
export type BlackjackHand = z.infer<typeof blackjackHandSchema>;

const seatFields = {
	/** Every coin put in: the bet, a split, doubles and insurance. */
	coins: z.number(),
	hands: z.array(blackjackHandSchema),
	/** Coins on insurance; 0 when turned down, null while not answered. */
	insurance: z.number().nullable(),
	insurancePayout: z.number(),
	payout: z.number(),
};

export const blackjackSeatSchema = z.object({
	...seatFields,
	/** 0 is dealt to and plays first. */
	position: z
		.number()
		.int()
		.min(0)
		.max(BLACKJACK_SEATS - 1),
	user: playerSchema.nullable(),
});
export type BlackjackSeat = z.infer<typeof blackjackSeatSchema>;

export const blackjackRoundSchema = z.object({
	/** The open card of the dealer; none before the deal. */
	dealer: cardsSchema,
	/** When betting, the insurance question or the turn ends by itself. */
	endsAt: z.string().nullable(),
	/** Published before the first bet, checked on the fairness page after it. */
	hash: z.string(),
	number: z.number(),
	phase: blackjackPhaseSchema,
	publicSeed: z.string(),
	seats: z.array(blackjackSeatSchema),
	/** Counts the decisions of the round; a move names the one it answers. */
	step: z.number(),
	/** Whose turn it is, and with which of their hands. */
	turn: z.object({ hand: z.number(), position: z.number() }).nullable(),
});
export type BlackjackRound = z.infer<typeof blackjackRoundSchema>;

/** A round that is over, with every card that was dealt. */
export const blackjackEndedSchema = z.object({
	dealer: cardsSchema,
	number: z.number(),
	seats: z.array(blackjackSeatSchema),
	settledAt: z.string(),
});
export type BlackjackEnded = z.infer<typeof blackjackEndedSchema>;

export const blackjackViewSchema = z.object({
	last: blackjackEndedSchema.nullable(),
	/** The viewer's seat in `round`. */
	mine: z.number().nullable(),
	/** The viewer's seat in `last`. */
	mineLast: z.number().nullable(),
	/** The server's clock, for the countdown. */
	now: z.string(),
	round: blackjackRoundSchema,
	table: blackjackTableSchema,
	/** Players at each table now. */
	tables: z.array(
		z.object({ players: z.number(), table: blackjackTableSchema })
	),
});
export type BlackjackView = z.infer<typeof blackjackViewSchema>;

export const blackjackPastRoundSchema = z.object({
	coins: z.number(),
	dealer: cardsSchema,
	hash: z.string(),
	number: z.number(),
	/** What the hands and insurance gave back. */
	payout: z.number(),
	players: z.number(),
	settledAt: z.string(),
	table: blackjackTableSchema,
});
export type BlackjackPastRound = z.infer<typeof blackjackPastRoundSchema>;

/** One round of the caller. */
export const blackjackOwnRoundSchema = z.object({
	...seatFields,
	/** Empty while the round is open, and when it was given back. */
	dealer: cardsSchema,
	id: z.string(),
	number: z.number(),
	settledAt: z.string().nullable(),
	status: blackjackStatusSchema,
	table: blackjackTableSchema,
});
export type BlackjackOwnRound = z.infer<typeof blackjackOwnRoundSchema>;

const pageOf = <T extends z.ZodType>(item: T) =>
	z.object({ items: z.array(item), nextCursor: z.string().nullable() });

export const blackjackHistorySchema = pageOf(blackjackPastRoundSchema);
export const blackjackOwnRoundsSchema = pageOf(blackjackOwnRoundSchema);

export const blackjackVerificationSchema = z.object({
	computedHash: z.string(),
	dealer: cardsSchema,
	/** The six decks as they were shuffled, the first card first. */
	deck: z.string(),
	/** The hands of each seat, in the order of the seats. No names. */
	hands: z.array(z.array(cardsSchema)),
	hash: z.string(),
	matches: z.boolean(),
	number: z.number(),
	publicSeed: z.string(),
	serverSeed: z.string(),
	settledAt: z.string(),
	table: blackjackTableSchema,
});
export type BlackjackVerification = z.infer<typeof blackjackVerificationSchema>;

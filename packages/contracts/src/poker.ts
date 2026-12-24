/**
 * Poker (#848) wire contracts (`/api/casino/poker/*`). No Limit Texas Hold'em
 * between players, with Lucky Coins only. The rules, the blinds and the limits
 * are in ./poker-rules, the pots in ./poker-pots.
 *
 * The two cards of a player are in `pokerCardsSchema`, the answer of one read
 * for that player alone. The table and every other public answer hold them only
 * when they were shown at the end of a hand.
 */
import { z } from "zod";

import { POKER_PLAYS, POKER_SEATS, POKER_TABLES } from "./poker-rules";

export const pokerTableSchema = z.enum(POKER_TABLES);

export const pokerTableQuerySchema = z.object({
	table: pokerTableSchema.default("scrap"),
});

/* -------------------------------- requests -------------------------------- */

const coins = z.number().int().min(1).max(1_000_000);
/** A chair at the table, 0 first, clockwise. */
const place = z
	.number()
	.int()
	.min(0)
	.max(POKER_SEATS - 1);

/** The limits of the table are checked by the service, on the whole stack. */
export const pokerSitSchema = z.strictObject({
	coins,
	place,
	table: pokerTableSchema,
});
export type PokerSitInput = z.infer<typeof pokerSitSchema>;

export const pokerTopUpSchema = z.strictObject({
	coins,
	table: pokerTableSchema,
});
export type PokerTopUpInput = z.infer<typeof pokerTopUpSchema>;

export const pokerSitOutSchema = z.strictObject({
	/** True to sit out from the next hand on, false to be dealt in again. */
	out: z.boolean(),
	table: pokerTableSchema,
});
export type PokerSitOutInput = z.infer<typeof pokerSitOutSchema>;

export const pokerLeaveSchema = z.strictObject({ table: pokerTableSchema });
export type PokerLeaveInput = z.infer<typeof pokerLeaveSchema>;

export const pokerMoveSchema = z.strictObject({
	move: z.enum(POKER_PLAYS),
	/** The hand the player was shown: a later one is never played by mistake. */
	round: z.number().int().min(1),
	/** `round.step` the player was shown: one decision is never made twice. */
	step: z.number().int().min(0),
	table: pokerTableSchema,
	/** With a raise: the whole bet of this betting round, not what is added. */
	to: coins.optional(),
});
export type PokerMoveInput = z.infer<typeof pokerMoveSchema>;

/* -------------------------------- responses ------------------------------- */

const playerSchema = z.object({
	avatar: z.string(),
	id: z.string(),
	name: z.string(),
	nameColor: z.string(),
	steamId: z.string(),
});

const cardsSchema = z.array(z.string());

/** What a player did in one hand. */
const handSchema = z.object({
	acted: z.boolean(),
	/** Put in in this betting round. */
	bet: z.number(),
	/** Shown at the end of the hand; empty in every other case. */
	cards: cardsSchema,
	/** Put in in the whole hand. */
	coins: z.number(),
	folded: z.boolean(),
	/** Won from the pots, their own coins included. */
	payout: z.number(),
});

export const pokerSeatSchema = z.object({
	/** Null for a player who sits at the table without being in the hand. */
	hand: handSchema.nullable(),
	/** Sits out, or leaves when the hand is over. */
	out: z.boolean(),
	place,
	/** Coins in front of the player, without those in the pots. */
	stack: z.number(),
	user: playerSchema.nullable(),
});
export type PokerSeat = z.infer<typeof pokerSeatSchema>;

export const pokerRoundSchema = z.object({
	board: cardsSchema,
	/** The places of the button and the blinds; null before the first deal. */
	button: place.nullable(),
	/** When the cards are dealt or the turn ends by itself. */
	endsAt: z.string().nullable(),
	/** Published before the deal, checked on the fairness page after it. */
	hash: z.string(),
	/** The bet to match in this betting round. */
	high: z.number(),
	number: z.number(),
	/** False while the table waits for the next deal. */
	playing: z.boolean(),
	publicSeed: z.string(),
	/** The last full raise. */
	raise: z.number(),
	/** Everybody at the table, by place. */
	seats: z.array(pokerSeatSchema),
	/** Counts the decisions of the hand; a move names the one it answers. */
	step: z.number(),
	/** The place whose turn it is. */
	turn: place.nullable(),
});
export type PokerRound = z.infer<typeof pokerRoundSchema>;

/** A hand that is over. `hand` is set in all of its seats. */
export const pokerEndedSchema = z.object({
	board: cardsSchema,
	button: place.nullable(),
	number: z.number(),
	seats: z.array(pokerSeatSchema),
	settledAt: z.string(),
});
export type PokerEnded = z.infer<typeof pokerEndedSchema>;

export const pokerViewSchema = z.object({
	last: pokerEndedSchema.nullable(),
	/** The viewer's place at the table. */
	mine: place.nullable(),
	/** The server's clock, for the countdown. */
	now: z.string(),
	round: pokerRoundSchema,
	table: pokerTableSchema,
	/** Players at each table now. */
	tables: z.array(z.object({ players: z.number(), table: pokerTableSchema })),
});
export type PokerView = z.infer<typeof pokerViewSchema>;

/** The caller's own two cards in the hand that runs; empty when in none. */
export const pokerCardsSchema = z.object({
	cards: cardsSchema,
	round: z.number(),
});
export type PokerCards = z.infer<typeof pokerCardsSchema>;

export const pokerPastHandSchema = z.object({
	board: cardsSchema,
	/** Everything in the pots. */
	coins: z.number(),
	hash: z.string(),
	number: z.number(),
	players: z.number(),
	settledAt: z.string(),
	table: pokerTableSchema,
});
export type PokerPastHand = z.infer<typeof pokerPastHandSchema>;

/** One hand of the caller, once it is over. */
export const pokerOwnHandSchema = z.object({
	board: cardsSchema,
	cards: cardsSchema,
	coins: z.number(),
	folded: z.boolean(),
	hash: z.string(),
	id: z.string(),
	number: z.number(),
	payout: z.number(),
	settledAt: z.string(),
	status: z.enum(["settled", "refunded"]),
	table: pokerTableSchema,
});
export type PokerOwnHand = z.infer<typeof pokerOwnHandSchema>;

const pageOf = <T extends z.ZodType>(item: T) =>
	z.object({ items: z.array(item), nextCursor: z.string().nullable() });

export const pokerHistorySchema = pageOf(pokerPastHandSchema);
export const pokerOwnHandsSchema = pageOf(pokerOwnHandSchema);

/* -------------------------------- fairness -------------------------------- */

/** One card of the deck with what opens its hash. */
export const pokerOpenCardSchema = z.object({
	card: z.string(),
	/** Its place in the shuffled deck, 1 to 52. */
	position: z.number().int().min(1).max(52),
	salt: z.string(),
});
export type PokerOpenCard = z.infer<typeof pokerOpenCardSchema>;

/**
 * A hand that is over, as far as everybody may see it: the hash of all 52
 * cards, and only the cards that lay open. Folded and undealt cards stay
 * closed for good.
 */
export const pokerVerificationSchema = z.object({
	board: z.array(pokerOpenCardSchema),
	computedHash: z.string(),
	/** One hash per card of the deck, in the order of the deck. */
	deck: z.array(z.string()),
	hash: z.string(),
	/** The hash of the deck and the hash of every open card are right. */
	matches: z.boolean(),
	number: z.number(),
	publicSeed: z.string(),
	settledAt: z.string(),
	/** The hands that were shown, in the order they were dealt. No names. */
	shown: z.array(z.array(pokerOpenCardSchema)),
	table: pokerTableSchema,
});
export type PokerVerification = z.infer<typeof pokerVerificationSchema>;

/** The caller's own two cards in a hand that is over, folded ones too. */
export const pokerOwnVerificationSchema = z.object({
	cards: z.array(pokerOpenCardSchema),
});
export type PokerOwnVerification = z.infer<typeof pokerOwnVerificationSchema>;

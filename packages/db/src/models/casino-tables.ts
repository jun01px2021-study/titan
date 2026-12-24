// The casino tables (#848): a round of a table game and the seats in it. Made
// for roulette and shared by the games that follow; the rules of each game are
// in @hype/contracts (roulette-rules.ts, blackjack-rules.ts, poker-rules.ts,
// bingo-rules.ts and crash-rules.ts).
//
// A table is a stake level, not a row. An open round holds exactly the coins
// of its open seats: they left each balance with the bet and are paid, lost or
// given back in the one transaction that ends the round.
//
// A round with turns (blackjack) stays open until its last turn. `closesAt` is
// always the moment it goes on by itself: the end of betting, then of the turn
// that is running. `step` counts the decisions, so one is never made twice.
//
// A crash round (#155) closes just after its crash. `closesAt` gives the crash
// point away there, so it stays on the server while the round is open: pages get
// `startsAt`, the takeoff.
//
// A poker player keeps coins on the table between the rounds: a row of
// CasinoTableStack. Its `coins` and the `coins` of the player's open seat are
// together what they have at the table.
//
// Bingo (#220) has one table with a draw every half hour. `closesAt` is the last
// call, then `startsAt`, then the moment the first full card is there: with the
// order of the numbers in `result` that is all a draw needs after a restart.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

export const CASINO_TABLE_GAMES = [
	"roulette",
	"blackjack",
	"poker",
	"bingo",
	"crash",
] as const;
export type CasinoTableGame = (typeof CASINO_TABLE_GAMES)[number];

export const CASINO_ROUND_STATUSES = ["open", "settled", "refunded"] as const;
export type CasinoRoundStatus = (typeof CASINO_ROUND_STATUSES)[number];

/** What an open round of a game with turns waits for. */
export const CASINO_ROUND_PHASES = ["betting", "insurance", "playing"] as const;
export type CasinoRoundPhase = (typeof CASINO_ROUND_PHASES)[number];

/* -------------------------------------------------------------------------- */
/* CasinoTableRound: one round at one table.                                   */
/* -------------------------------------------------------------------------- */
/** Where a poker hand stands (PokerHand in poker-rules.ts). */
const casinoPokerHandSchema = new Schema(
	{
		aggressor: { min: 0, type: Number },
		/** The places of the button and the blinds; the next hand starts there. */
		big: { min: 0, required: true, type: Number },
		button: { min: 0, required: true, type: Number },
		high: { default: 0, min: 0, required: true, type: Number },
		raise: { default: 0, min: 0, required: true, type: Number },
		small: { min: 0, required: true, type: Number },
		turn: { min: 0, type: Number },
	},
	{ _id: false }
);

/** How a bingo draw ended (BingoPot and BingoResult in bingo-rules.ts). */
const casinoBingoEndSchema = new Schema(
	{
		full: { min: 0, required: true, type: Number },
		/** How many numbers were out at the first full card, and at the line. */
		fullBall: { min: 1, required: true, type: Number },
		/** Lucky Coins the house added to the pot. */
		house: { min: 0, required: true, type: Number },
		line: { min: 0, required: true, type: Number },
		lineBall: { min: 1, required: true, type: Number },
	},
	{ _id: false }
);

const casinoTableRoundSchema = new Schema(
	{
		/** Bingo: the pot and the winning numbers, once the draw is over. */
		bingo: { default: undefined, type: casinoBingoEndSchema },
		/** Cards that lie open for everybody at a poker table. */
		board: { default: undefined, type: [String] },
		/**
		 * Goes up when a poker player sits down, leaves or changes a stack, and
		 * when a crash player cashes out.
		 */
		changes: { min: 0, type: Number },
		/** When betting ends; set by the first bet. With turns: when one ends. */
		closesAt: { type: Date },
		/** Lucky Coins bet, everybody's. */
		coins: { default: 0, min: 0, required: true, type: Number },
		createdAt: { required: true, type: Date },
		/** Cards of the dealer that lie open; all of them once it is settled. */
		dealer: { default: undefined, type: [String] },
		/** Cards taken from the top of the deck so far; bingo cards given out. */
		drawn: { min: 0, type: Number },
		game: { enum: CASINO_TABLE_GAMES, required: true, type: String },
		/**
		 * sha256(`${serverSeed}-${publicSeed}-${number}-${result}`); of the hashes
		 * of the single cards in poker (services/casino/poker-fair.ts).
		 */
		hash: { required: true, type: String },
		/** Poker: the hand that runs, or the places of the one before it. */
		hand: { default: undefined, type: casinoPokerHandSchema },
		/** Counts the rounds of a game over all its tables. */
		number: { min: 1, required: true, type: Number },
		/** The result, once the round is settled (`result` is secret till then). */
		outcome: { type: String },
		/** Lucky Coins paid to the winners. */
		payout: { default: 0, min: 0, required: true, type: Number },
		phase: { enum: CASINO_ROUND_PHASES, type: String },
		publicSeed: { required: true, type: String },
		/** Drawn with the round, before the first bet. Secret until the end. */
		result: { required: true, select: false, type: String },
		seatCount: { default: 0, min: 0, required: true, type: Number },
		serverSeed: { required: true, select: false, type: String },
		settledAt: { type: Date },
		/** When the numbers of a bingo draw begin to come out. */
		/** Crash: the takeoff, when betting ends; set by the first bet. */
		startsAt: { type: Date },
		status: {
			default: "open",
			enum: CASINO_ROUND_STATUSES,
			required: true,
			type: String,
		},
		/** Goes up with every decision of a game with turns. */
		step: { min: 0, type: Number },
		table: { required: true, type: String },
	},
	{ collection: "casino_table_rounds", versionKey: false }
);
casinoTableRoundSchema.index({ game: 1, number: 1 }, { unique: true });
casinoTableRoundSchema.index({ hash: 1 });
// At most one open round at a table.
casinoTableRoundSchema.index(
	{ game: 1, table: 1 },
	{
		name: "one_open_round",
		partialFilterExpression: { status: "open" },
		unique: true,
	}
);
// The last results of a table and its history (cursor on number).
casinoTableRoundSchema.index({
	game: 1,
	table: 1,
	status: 1,
	number: -1,
	_id: -1,
});
// Rounds whose betting time or turn is over.
casinoTableRoundSchema.index({ status: 1, closesAt: 1 });

export const CasinoTableRoundModel = defineModel(
	"CasinoTableRound",
	casinoTableRoundSchema
);
export type CasinoTableRound = InferSchemaType<typeof casinoTableRoundSchema>;

/* -------------------------------------------------------------------------- */
/* CasinoTableSeat: one player in one round, with every bet they made in it.   */
/* -------------------------------------------------------------------------- */
const casinoTableBetSchema = new Schema(
	{
		coins: { min: 1, required: true, type: Number },
		/** What the bet gave back, the coins put in included. */
		payout: { default: 0, min: 0, required: true, type: Number },
		/** The place on the table, as the rules of the game name it. */
		spot: { required: true, type: String },
	},
	{ _id: false }
);

/** The cards of one hand and the coins on it (a game played with cards). */
const casinoTableHandSchema = new Schema(
	{
		cards: { default: [], type: [String] },
		coins: { min: 1, required: true, type: Number },
		/** It takes no more cards. */
		done: { default: false, required: true, type: Boolean },
		doubled: { default: false, required: true, type: Boolean },
	},
	{ _id: false }
);

/** A bingo card: its number in the draw and its 25 cells, row by row. */
const casinoBingoCardSchema = new Schema(
	{
		cells: { required: true, type: [Number] },
		number: { min: 1, required: true, type: Number },
	},
	{ _id: false }
);

/** What a poker player did in a hand (PokerSeatState in poker-rules.ts). */
const casinoPokerSeatSchema = new Schema(
	{
		acted: { default: false, required: true, type: Boolean },
		/** Put in in this betting round. */
		bet: { default: 0, min: 0, required: true, type: Number },
		folded: { default: false, required: true, type: Boolean },
		/** The last turn ran out; unset while there was none. */
		missed: { type: Boolean },
		/** What the player had left when the hand was over. */
		stack: { min: 0, type: Number },
	},
	{ _id: false }
);

const casinoTableSeatSchema = new Schema(
	{
		/** Crash: cashes out by itself at this multiplier, in hundredths. */
		auto: { min: 101, type: Number },
		bets: { default: [], type: [casinoTableBetSchema] },
		/** The cards of a bingo player. */
		bingo: { default: undefined, type: [casinoBingoCardSchema] },
		/** A poker hand that was shown at the end; hidden cards are in `hole`. */
		cards: { default: undefined, type: [String] },
		/** Crash: the multiplier the player got out at, in hundredths. */
		cashout: { min: 100, type: Number },
		/** The sum of the bets. */
		coins: { default: 0, min: 0, required: true, type: Number },
		createdAt: { required: true, type: Date },
		game: { enum: CASINO_TABLE_GAMES, required: true, type: String },
		/** What the seat was dealt; none in a game without cards. */
		hands: { default: undefined, type: [casinoTableHandSchema] },
		/** The two cards of a poker player: for that player alone. */
		hole: { default: undefined, select: false, type: [String] },
		/** Coins on insurance; 0 when turned down, unset while not answered. */
		insurance: { min: 0, type: Number },
		number: { min: 1, required: true, type: Number },
		outcome: { type: String },
		/** The sum of the bets' payouts: one ledger entry pays it. */
		payout: { default: 0, min: 0, required: true, type: Number },
		poker: { default: undefined, type: casinoPokerSeatSchema },
		/** The place at the table where that counts, 0 first. */
		position: { min: 0, type: Number },
		roundId: { ref: "CasinoTableRound", required: true, type: ObjectId },
		settledAt: { type: Date },
		status: {
			default: "open",
			enum: CASINO_ROUND_STATUSES,
			required: true,
			type: String,
		},
		table: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "casino_table_seats", versionKey: false }
);
// One seat for a player in a round: its bets, and one payout.
casinoTableSeatSchema.index({ roundId: 1, userId: 1 }, { unique: true });
// A player's own rounds (cursor on number), and what they still have open.
casinoTableSeatSchema.index({ userId: 1, game: 1, number: -1, _id: -1 });
casinoTableSeatSchema.index({ userId: 1, status: 1 });

export const CasinoTableSeatModel = defineModel(
	"CasinoTableSeat",
	casinoTableSeatSchema
);
export type CasinoTableSeat = InferSchemaType<typeof casinoTableSeatSchema>;

/* -------------------------------------------------------------------------- */
/* CasinoTableStack: a player at a poker table, with the coins on it.          */
/* -------------------------------------------------------------------------- */
const casinoTableStackSchema = new Schema(
	{
		/** Coins in front of the player, without those in the pots. */
		coins: { default: 0, min: 0, required: true, type: Number },
		createdAt: { required: true, type: Date },
		game: { enum: CASINO_TABLE_GAMES, required: true, type: String },
		/** Left the table; what the hand still gives them is paid with it. */
		leaving: { default: false, required: true, type: Boolean },
		/** Hands in a row in which the player let the time run out. */
		misses: { default: 0, min: 0, required: true, type: Number },
		/** Since when the player sits out; unset while they play. */
		outSince: { type: Date },
		/** Came in between two hands: pays a big blind for the first one. */
		owes: { default: false, required: true, type: Boolean },
		position: { min: 0, required: true, type: Number },
		table: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "casino_table_stacks", versionKey: false }
);
// One player on a chair, and one chair for a player.
casinoTableStackSchema.index(
	{ game: 1, table: 1, position: 1 },
	{ unique: true }
);
casinoTableStackSchema.index(
	{ game: 1, table: 1, userId: 1 },
	{ unique: true }
);
casinoTableStackSchema.index({ userId: 1 });

export const CasinoTableStackModel = defineModel(
	"CasinoTableStack",
	casinoTableStackSchema
);
export type CasinoTableStack = InferSchemaType<typeof casinoTableStackSchema>;

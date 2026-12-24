// The casino tables (#848): a round of a table game and the seats in it. Made
// for roulette and shared by the games that follow; the rules of each game are
// in @hype/contracts (roulette-rules.ts).
//
// A table is a stake level, not a row. An open round holds exactly the coins
// of its open seats: they left each balance with the bet and are paid, lost or
// given back in the one transaction that ends the round.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

export const CASINO_TABLE_GAMES = ["roulette"] as const;
export type CasinoTableGame = (typeof CASINO_TABLE_GAMES)[number];

export const CASINO_ROUND_STATUSES = ["open", "settled", "refunded"] as const;
export type CasinoRoundStatus = (typeof CASINO_ROUND_STATUSES)[number];

/* -------------------------------------------------------------------------- */
/* CasinoTableRound: one round at one table.                                   */
/* -------------------------------------------------------------------------- */
const casinoTableRoundSchema = new Schema(
	{
		/** When betting ends; set by the first bet of the round. */
		closesAt: { type: Date },
		/** Lucky Coins bet, everybody's. */
		coins: { default: 0, min: 0, required: true, type: Number },
		createdAt: { required: true, type: Date },
		game: { enum: CASINO_TABLE_GAMES, required: true, type: String },
		/** sha256(`${serverSeed}-${publicSeed}-${number}-${result}`). */
		hash: { required: true, type: String },
		/** Counts the rounds of a game over all its tables. */
		number: { min: 1, required: true, type: Number },
		/** The result, once the round is settled (`result` is secret till then). */
		outcome: { type: String },
		/** Lucky Coins paid to the winners. */
		payout: { default: 0, min: 0, required: true, type: Number },
		publicSeed: { required: true, type: String },
		/** Drawn with the round, before the first bet. Secret until the end. */
		result: { required: true, select: false, type: String },
		seatCount: { default: 0, min: 0, required: true, type: Number },
		serverSeed: { required: true, select: false, type: String },
		settledAt: { type: Date },
		status: {
			default: "open",
			enum: CASINO_ROUND_STATUSES,
			required: true,
			type: String,
		},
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
// Rounds whose betting time is over.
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

const casinoTableSeatSchema = new Schema(
	{
		bets: { default: [], type: [casinoTableBetSchema] },
		/** The sum of the bets. */
		coins: { default: 0, min: 0, required: true, type: Number },
		createdAt: { required: true, type: Date },
		game: { enum: CASINO_TABLE_GAMES, required: true, type: String },
		number: { min: 1, required: true, type: Number },
		outcome: { type: String },
		/** The sum of the bets' payouts: one ledger entry pays it. */
		payout: { default: 0, min: 0, required: true, type: Number },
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

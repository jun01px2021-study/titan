// Bets with Lucky Coins on the outcome of a community vote (#397). Staff turn
// them on for a vote: that makes its pool. An open pool holds exactly the coins
// of its open bets: they left each balance with the bet and are paid out or
// given back in the one transaction that ends the pool.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

export const VOTE_BET_POOL_STATUSES = ["open", "settled", "refunded"] as const;
export const VOTE_BET_STATUSES = ["open", "won", "lost", "refunded"] as const;

/* -------------------------------------------------------------------------- */
/* VoteBetPool: the bets on one vote. A vote has a second one only when staff  */
/* turned the bets off and on again.                                           */
/* -------------------------------------------------------------------------- */
const voteBetPoolSchema = new Schema(
	{
		/**
		 * Goes up with every ballot while the pool is open, so a ballot and the
		 * end of the pool never pass each other: one of the two runs again.
		 */
		ballots: { default: 0, min: 0, required: true, type: Number },
		/** Players who bet. */
		betCount: { default: 0, min: 0, required: true, type: Number },
		/** No bet from this moment on. */
		closesAt: { required: true, type: Date },
		/** Lucky Coins bet, everybody's. */
		coins: { default: 0, min: 0, required: true, type: Number },
		createdAt: { required: true, type: Date },
		/** The end of the vote, which cannot change while the pool is open. */
		endsAt: { required: true, type: Date },
		/** Staff who turned the bets on. */
		openedBy: { ref: "User", required: true, type: ObjectId },
		/** Why the stakes went back (VOTE_BET_REFUNDS in @hype/contracts). */
		refund: { type: String },
		settledAt: { type: Date },
		status: {
			default: "open",
			enum: VOTE_BET_POOL_STATUSES,
			required: true,
			type: String,
		},
		voteId: { ref: "Vote", required: true, type: ObjectId },
		winnerOptionId: { ref: "VoteOption", type: ObjectId },
	},
	{ collection: "vote_bet_pools", versionKey: false }
);
// At most one open pool for a vote.
voteBetPoolSchema.index(
	{ voteId: 1 },
	{
		name: "one_open_pool",
		partialFilterExpression: { status: "open" },
		unique: true,
	}
);
// The last pool of a vote, for its page.
voteBetPoolSchema.index({ voteId: 1, _id: -1 });
// Pools whose vote ended.
voteBetPoolSchema.index({ status: 1, endsAt: 1 });

export const VoteBetPoolModel = defineModel("VoteBetPool", voteBetPoolSchema);
export type VoteBetPool = InferSchemaType<typeof voteBetPoolSchema>;

/* -------------------------------------------------------------------------- */
/* VoteBet: one player in one pool, on one option.                             */
/* -------------------------------------------------------------------------- */
const voteBetSchema = new Schema(
	{
		/** Everything the player put on the option. */
		coins: { default: 0, min: 0, required: true, type: Number },
		createdAt: { required: true, type: Date },
		optionId: { ref: "VoteOption", required: true, type: ObjectId },
		/** Coins given back or won, the stake included. */
		payout: { default: 0, min: 0, required: true, type: Number },
		poolId: { ref: "VoteBetPool", required: true, type: ObjectId },
		settledAt: { type: Date },
		status: {
			default: "open",
			enum: VOTE_BET_STATUSES,
			required: true,
			type: String,
		},
		userId: { ref: "User", required: true, type: ObjectId },
		voteId: { ref: "Vote", required: true, type: ObjectId },
	},
	{ collection: "vote_bets", versionKey: false }
);
// One bet for a player in a pool: one option, one payout.
voteBetSchema.index({ poolId: 1, userId: 1 }, { unique: true });
// What a player still has open.
voteBetSchema.index({ userId: 1, status: 1 });

export const VoteBetModel = defineModel("VoteBet", voteBetSchema);
export type VoteBet = InferSchemaType<typeof voteBetSchema>;

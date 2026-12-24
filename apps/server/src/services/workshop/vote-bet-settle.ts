// The end of the bets on a vote (#397), in one transaction: the pool is closed
// first, then every bet is paid or given back. Called by everything that ends a
// vote: the job at its end date (jobs/vote-bets.ts), closing, accepting and
// deleting it (./votes.ts), staff turning the bets off (./vote-bets.ts) and the
// weekly Lucky Coins reset (../coinflip/return-held-coins.ts).
import { coinsText } from "@hype/contracts/coinflip";
import {
	VOTE_BET_REFUND_TEXT,
	type VoteBetPoolStatus,
	type VoteBetRefund,
	type VoteBetStatus,
} from "@hype/contracts/vote-bets";
import {
	NotificationModel,
	VoteBetModel,
	VoteBetPoolModel,
	VoteModel,
	VoteOptionModel,
	VoteResultModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { awardCoins, type GameRef, returnCoins } from "../coinflip/escrow";
import { type ClientSession, type ObjectId, toObjectId } from "./common";
import {
	refundAll,
	type VoteBetOutcome,
	voteBetOutcome,
} from "./vote-bet-rules";
import { isResolved } from "./vote-rules";

export interface PoolRow {
	_id: ObjectId;
	betCount: number;
	closesAt: Date;
	coins: number;
	endsAt: Date;
	refund?: VoteBetRefund | null;
	status: VoteBetPoolStatus;
	voteId: ObjectId;
	winnerOptionId?: ObjectId | null;
}

export interface BetRow {
	_id: ObjectId;
	coins: number;
	optionId: ObjectId;
	payout: number;
	status: VoteBetStatus;
	userId: ObjectId;
}

export const voteBetRef = (refId: ObjectId): GameRef => ({
	refId,
	refType: "VoteBet",
});

export const openPoolOf = (voteId: ObjectId, session: ClientSession) =>
	VoteBetPoolModel.findOne({ status: "open", voteId })
		.session(session)
		.lean<PoolRow>();

/**
 * A ballot writes the open pool of its vote, so it cannot be counted while the
 * pool ends: one of the two transactions runs again.
 */
export async function countBallot(
	voteId: ObjectId,
	session: ClientSession
): Promise<void> {
	await VoteBetPoolModel.updateOne(
		{ status: "open", voteId },
		{ $inc: { ballots: 1 } },
		{ session }
	);
}

/** What ends the bets before the end date of the vote. */
export type EarlyEnd = "closed" | "deleted" | "off" | "reset";

/** Normal votes per option: those of tickets never decide. */
async function ballotsOf(voteId: ObjectId, session: ClientSession) {
	const rows = await VoteResultModel.aggregate<{ _id: ObjectId; n: number }>([
		{ $match: { voteId, votingTicket: { $ne: true } } },
		{ $group: { _id: "$optionId", n: { $sum: 1 } } },
	]).session(session);
	return new Map(rows.map(({ _id, n }) => [String(_id), n]));
}

interface PaidBet extends BetRow {
	paid: number;
	result: Exclude<VoteBetStatus, "open">;
}

function resultOf(outcome: VoteBetOutcome, paid: number) {
	if (outcome.refund) {
		return "refunded" as const;
	}
	return paid > 0 ? ("won" as const) : ("lost" as const);
}

async function pay(
	voteId: ObjectId,
	bets: readonly PaidBet[],
	session: ClientSession
): Promise<void> {
	const ref = voteBetRef(voteId);
	for (const bet of bets) {
		if (bet.result === "refunded") {
			// biome-ignore lint/performance/noAwaitInLoops: one session, one write at a time
			await returnCoins(ref, bet.userId, bet.coins, session);
		} else if (bet.paid > 0) {
			await awardCoins(ref, bet.userId, bet.paid, session);
		}
	}
}

const TITLES = {
	lost: "You lost a bet on a vote",
	refunded: "Lucky Coins back from a vote",
	won: "You won a bet on a vote",
} as const;

async function tell(
	pool: PoolRow,
	bets: readonly PaidBet[],
	outcome: VoteBetOutcome,
	now: Date,
	session: ClientSession
): Promise<void> {
	const vote = await VoteModel.findById(pool.voteId, { title: 1 })
		.session(session)
		.lean();
	const option = outcome.winnerId
		? await VoteOptionModel.findById(outcome.winnerId, { text: 1 })
				.session(session)
				.lean()
		: null;
	const name = `"${(vote?.title ?? "A vote").slice(0, 100)}"`;
	const lines = {
		lost: (bet: PaidBet) =>
			`${name} ended with "${option?.text ?? ""}". Your ${coinsText(bet.coins)} went to the winners.`,
		refunded: (bet: PaidBet) =>
			`${name}: ${outcome.refund ? VOTE_BET_REFUND_TEXT[outcome.refund] : ""} You got your ${coinsText(bet.coins)} back.`,
		won: (bet: PaidBet) =>
			`${name} ended with "${option?.text ?? ""}". You get ${coinsText(bet.paid)}.`,
	};
	await NotificationModel.insertMany(
		bets.map((bet) => ({
			category: "casino" as const,
			createdAt: now,
			message: lines[bet.result](bet),
			payload: {
				href: `/forum/votes/${pool.voteId}`,
				voteId: String(pool.voteId),
			},
			recipientId: bet.userId,
			title: TITLES[bet.result],
			type: `votebet.${bet.result}`,
		})),
		{ session }
	);
}

/**
 * End the open bets of a vote: by its result when its end date passed, or with
 * every stake given back when it ended early (`why`). A deleted vote always
 * gives them back. False when there is nothing to end, so a second call never
 * pays again.
 */
export async function endVoteBets(
	voteId: ObjectId,
	now: Date,
	session: ClientSession,
	why?: EarlyEnd
): Promise<boolean> {
	const pool = await openPoolOf(voteId, session);
	if (!pool) {
		return false;
	}
	const early = why === "deleted" || pool.endsAt > now ? why : undefined;
	if (pool.endsAt > now && !early) {
		return false;
	}
	const bets = await VoteBetModel.find({ poolId: pool._id, status: "open" })
		.sort({ createdAt: 1, _id: 1 })
		.session(session)
		.lean<BetRow[]>();
	const stakes = bets.map((bet) => ({
		coins: bet.coins,
		optionId: String(bet.optionId),
	}));
	const outcome = early
		? refundAll(stakes, early)
		: voteBetOutcome(stakes, await ballotsOf(voteId, session));
	// Before anything is paid: whoever does not close the pool pays nothing.
	const closed = await VoteBetPoolModel.updateOne(
		{ _id: pool._id, status: "open" },
		{
			$set: {
				settledAt: now,
				status: outcome.refund ? "refunded" : "settled",
				...(outcome.refund ? { refund: outcome.refund } : {}),
				...(outcome.winnerId
					? { winnerOptionId: toObjectId(outcome.winnerId) }
					: {}),
			},
		},
		{ session }
	);
	if (closed.modifiedCount !== 1) {
		return false;
	}
	if (bets.length === 0) {
		return true;
	}
	const ended = bets.map((bet, index) => {
		const paid = outcome.payouts[index] ?? 0;
		return { ...bet, paid, result: resultOf(outcome, paid) };
	});
	await pay(voteId, ended, session);
	await VoteBetModel.bulkWrite(
		ended.map((bet) => ({
			updateOne: {
				filter: { _id: bet._id },
				update: {
					$set: { payout: bet.paid, settledAt: now, status: bet.result },
				},
			},
		})),
		{ session }
	);
	await tell(pool, ended, outcome, now, session);
	return true;
}

export interface EndedVoteBets {
	ended: number;
	/** Pools that could not be ended; the next run tries them again. */
	failed: string[];
}

async function endEach(
	pools: readonly { _id: ObjectId; voteId: ObjectId; why?: EarlyEnd }[],
	now: Date
): Promise<EndedVoteBets> {
	const result: EndedVoteBets = { ended: 0, failed: [] };
	for (const { _id, voteId, why } of pools) {
		try {
			// biome-ignore lint/performance/noAwaitInLoops: one transaction per vote
			if (await withTransaction((s) => endVoteBets(voteId, now, s, why))) {
				result.ended += 1;
			}
		} catch (error) {
			result.failed.push(`${_id}: ${String(error)}`);
		}
	}
	return result;
}

/**
 * Job body: end the bets of every vote whose end date passed. A vote that was
 * closed or removed without its bets (by hand, in the database) is found here.
 */
export async function endDueVoteBets(now = new Date()): Promise<EndedVoteBets> {
	const open = await VoteBetPoolModel.find({ status: "open" })
		.sort({ endsAt: 1 })
		.lean<PoolRow[]>();
	const votes = await VoteModel.find(
		{ _id: { $in: open.map((pool) => pool.voteId) } },
		{ deleted: 1, result: 1 }
	).lean();
	const byId = new Map(votes.map((vote) => [String(vote._id), vote]));
	const due = open.flatMap(({ _id, endsAt, voteId }) => {
		const vote = byId.get(String(voteId));
		if (!vote || vote.deleted) {
			return [{ _id, voteId, why: "deleted" as const }];
		}
		if (endsAt <= now) {
			return [{ _id, voteId }];
		}
		return isResolved(vote.result)
			? [{ _id, voteId, why: "closed" as const }]
			: [];
	});
	return await endEach(due, now);
}

/** The weekly reset: end every pool with coins in it; how many ended. */
export async function refundVoteBets(now: Date): Promise<number> {
	const open = await VoteBetPoolModel.find({
		betCount: { $gt: 0 },
		status: "open",
	}).lean<PoolRow[]>();
	const { ended, failed } = await endEach(
		open.map(({ _id, voteId }) => ({ _id, voteId, why: "reset" as const })),
		now
	);
	if (failed.length > 0) {
		throw new Error(`Bets on votes not given back: ${failed.join("; ")}`);
	}
	return ended;
}

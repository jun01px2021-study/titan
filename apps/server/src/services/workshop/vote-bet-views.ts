// The bets on a vote as its page shows them (#397). The coins on each option
// say what players expect to win, so they stay hidden as long as the results of
// the vote are hidden from the viewer.
import type { VoteBetsView } from "@hype/contracts/vote-bets";
import { VoteBetModel, VoteBetPoolModel } from "@hype/db";

import { type ObjectId, toObjectId } from "./common";
import { type BettableVote, betsBlocked } from "./vote-bet-rules";
import type { BetRow, PoolRow } from "./vote-bet-settle";

/** The last pool of a vote: a vote has a second one only when staff reopened. */
export const latestPoolOf = (voteId: ObjectId) =>
	VoteBetPoolModel.findOne({ voteId }).sort({ _id: -1 }).lean<PoolRow>();

/**
 * Staff see the switch on a vote that can have bets. The weekly reset only
 * delays them, so the switch stays and says so on a click.
 */
export function canSetVoteBets(
	vote: BettableVote,
	options: number,
	{ betsOpen, mod }: { betsOpen: boolean; mod: boolean }
): boolean {
	const blocked = betsBlocked(vote, options, new Date());
	return mod && (betsOpen || !blocked || blocked.code === "COINS_RESET_FIRST");
}

async function totalsOf(poolId: ObjectId) {
	const rows = await VoteBetModel.aggregate<{ _id: ObjectId; coins: number }>([
		{ $match: { poolId } },
		{ $group: { _id: "$optionId", coins: { $sum: "$coins" } } },
		{ $sort: { _id: 1 } },
	]);
	return rows.map(({ _id, coins }) => ({ coins, optionId: String(_id) }));
}

export type VoteBetsRead = Omit<VoteBetsView, "closesAt"> & { closesAt: Date };

/** null: the vote has no bets, or staff turned them off before anybody bet. */
export async function voteBetsView(
	pool: PoolRow | null,
	viewer: {
		id: string | null;
		own: boolean;
		resultsHidden: boolean;
		votingOpen: boolean;
	}
): Promise<VoteBetsRead | null> {
	if (
		!pool ||
		(pool.betCount === 0 && pool.status !== "open" && pool.refund !== "no-bets")
	) {
		return null;
	}
	const [mine, totals] = await Promise.all([
		viewer.id
			? VoteBetModel.findOne({
					poolId: pool._id,
					userId: toObjectId(viewer.id),
				}).lean<BetRow>()
			: null,
		viewer.resultsHidden ? null : totalsOf(pool._id),
	]);
	const winner = viewer.resultsHidden ? null : pool.winnerOptionId;
	return {
		betCount: pool.betCount,
		bettingOpen:
			viewer.votingOpen && pool.status === "open" && pool.closesAt > new Date(),
		closesAt: pool.closesAt,
		coins: pool.coins,
		mine: mine
			? {
					coins: mine.coins,
					optionId: String(mine.optionId),
					payout: mine.payout,
					status: mine.status,
				}
			: null,
		own: viewer.own,
		refund: pool.refund ?? null,
		status: pool.status,
		totals,
		winnerOptionId: winner ? String(winner) : null,
	};
}

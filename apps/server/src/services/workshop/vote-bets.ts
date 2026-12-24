// Bets on the outcome of a community vote (#397): staff turn them on for one
// vote, players put Lucky Coins on one option. Lucky Coins are earned by
// playing and never sold (#1770). The end is in ./vote-bet-settle.ts, the rules
// in ./vote-bet-rules.ts, what the page shows in ./vote-bet-views.ts.
import { COIN_STAKE_MAX, coinsText } from "@hype/contracts/coinflip";
import {
	type PlaceVoteBetInput,
	type PlaceVoteBetResult,
	voteBetsCloseAt,
} from "@hype/contracts/vote-bets";
import {
	VoteBetModel,
	VoteBetPoolModel,
	VoteModel,
	VoteOptionModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { stakeCoins } from "../coinflip/escrow";
import { assertNotTradeBanned } from "../core/trade-bans";
import {
	type Actor,
	type ClientSession,
	forbiddenError,
	isModerator,
	notFoundError,
	type ObjectId,
	toObjectId,
	WorkshopError,
} from "./common";
import { betsBlocked, poolFull } from "./vote-bet-rules";
import {
	type BetRow,
	endVoteBets,
	openPoolOf,
	voteBetRef,
} from "./vote-bet-settle";
import { findVisibleVote } from "./vote-queries";

/* ------------------------------- the switch ------------------------------- */

async function openPool(
	voteId: ObjectId,
	staff: Actor,
	now: Date,
	session: ClientSession
): Promise<void> {
	if (await openPoolOf(voteId, session)) {
		return;
	}
	const vote = await VoteModel.findById(voteId).session(session).lean();
	if (!vote) {
		throw notFoundError("Vote");
	}
	const options = await VoteOptionModel.countDocuments({ voteId }, { session });
	const blocked = betsBlocked(vote, options, now);
	if (blocked || !vote.endsAt) {
		throw new WorkshopError(
			409,
			blocked?.code ?? "NO_END_DATE",
			blocked?.message ?? "Bets need a vote with an end date"
		);
	}
	// Writes the vote, so an edit at the same moment cannot slip in between.
	await VoteModel.updateOne(
		{ _id: voteId },
		{ $set: { updatedAt: now } },
		{ session, timestamps: false }
	);
	await VoteBetPoolModel.create(
		[
			{
				closesAt: voteBetsCloseAt(vote.createdAt, vote.endsAt),
				createdAt: now,
				endsAt: vote.endsAt,
				openedBy: toObjectId(staff.id),
				voteId,
			},
		],
		{ session }
	);
}

/**
 * PUT /votes/:id/bets: staff turn bets on or off. Off gives every stake back;
 * once the vote ended its result decides instead.
 */
export async function setVoteBets(
	actor: Actor,
	id: string,
	on: boolean,
	now = new Date()
): Promise<{ on: boolean }> {
	if (!isModerator(actor.role)) {
		throw forbiddenError();
	}
	const { _id } = await findVisibleVote(id, actor);
	await withTransaction(async (session) => {
		if (on) {
			await openPool(_id, actor, now, session);
		} else {
			await endVoteBets(_id, now, session, "off");
		}
	});
	return { on };
}

/* --------------------------------- betting -------------------------------- */

const closedError = () =>
	new WorkshopError(
		409,
		"BETS_CLOSED",
		"Bets on this vote are closed. Your coins were not taken."
	);

async function bet(
	voteId: ObjectId,
	userId: ObjectId,
	{ coins, optionId }: PlaceVoteBetInput,
	now: Date,
	session: ClientSession
): Promise<PlaceVoteBetResult> {
	await assertNotTradeBanned({ userId }, [], now, session);
	const pool = await openPoolOf(voteId, session);
	if (!pool || pool.closesAt <= now) {
		throw closedError();
	}
	const option = await VoteOptionModel.exists({
		_id: toObjectId(optionId),
		voteId,
	}).session(session);
	if (!option) {
		throw new WorkshopError(400, "INVALID_OPTION", "Invalid option");
	}
	// The debit writes the player's own row, so two requests of one player run
	// one after the other, and the second one sees the bet of the first.
	await stakeCoins(voteBetRef(voteId), userId, coins, session);
	const key = { poolId: pool._id, userId };
	const before = await VoteBetModel.findOne(key)
		.session(session)
		.lean<BetRow>();
	if (before && String(before.optionId) !== optionId) {
		throw new WorkshopError(
			409,
			"OTHER_OPTION",
			"You already bet on another option of this vote"
		);
	}
	const total = (before?.coins ?? 0) + coins;
	if (total > COIN_STAKE_MAX) {
		throw new WorkshopError(
			400,
			"BET_LIMIT",
			`At most ${coinsText(COIN_STAKE_MAX)} on one vote`
		);
	}
	if (!before && poolFull(pool.betCount)) {
		throw new WorkshopError(
			409,
			"POOL_FULL",
			"No more players can bet on this vote"
		);
	}
	await VoteBetModel.updateOne(
		key,
		{
			$set: { coins: total },
			$setOnInsert: { createdAt: now, optionId: toObjectId(optionId), voteId },
		},
		{ session, upsert: true }
	);
	const taken = await VoteBetPoolModel.updateOne(
		{ _id: pool._id, closesAt: { $gt: now }, status: "open" },
		{ $inc: { betCount: before ? 0 : 1, coins } },
		{ session }
	);
	if (taken.modifiedCount !== 1) {
		throw closedError();
	}
	return { coins: total, optionId };
}

/**
 * POST /votes/:id/bets: put Lucky Coins on an option. More coins can follow on
 * the same option; a bet cannot be moved or taken back. `clock` is read again
 * whenever the transaction runs again.
 */
export async function placeVoteBet(
	actor: Actor,
	id: string,
	input: PlaceVoteBetInput,
	clock: () => Date = () => new Date()
): Promise<PlaceVoteBetResult> {
	const vote = await findVisibleVote(id, actor);
	if (String(vote.userId) === actor.id) {
		throw new WorkshopError(
			403,
			"OWN_VOTE",
			"You made this vote, so you can't bet on it"
		);
	}
	const userId = toObjectId(actor.id);
	return await withTransaction((session) =>
		bet(vote._id, userId, input, clock(), session)
	);
}

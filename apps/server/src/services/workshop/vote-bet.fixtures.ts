// Votes with bets for the tests of #397: a vote with options A, B and C and an
// open pool, normal votes on it, and what a player holds.
import {
	LedgerEntryModel,
	mongoose,
	VoteBetModel,
	VoteBetPoolModel,
	VoteModel,
	VoteOptionModel,
	VoteResultModel,
} from "@hype/db";

import { profileOf, type TestUser } from "../casino/test-helpers";
import type { Actor } from "./common";
import { placeVoteBet } from "./vote-bets";

const { ObjectId } = mongoose.Types;
const HOUR = 3_600_000;

export const player = (user: TestUser): Actor => ({
	id: user.id,
	role: "user",
	steamId: user.steamId,
});
export const staffer = (): Actor => ({
	id: String(new ObjectId()),
	role: "mod",
	steamId: null,
});

export interface SeededVote {
	a: string;
	b: string;
	c: string;
	closesAt: Date;
	endsAt: Date;
	id: string;
}

/**
 * A vote asked a day ago that ends in three days, its bets open for two more
 * days. `pool: false` leaves the bets off.
 */
export async function seedVote(
	over: Record<string, unknown> = {},
	pool = true
): Promise<SeededVote> {
	const createdAt = new Date(Date.now() - 24 * HOUR);
	const endsAt = new Date(Date.now() + 72 * HOUR);
	const vote = await VoteModel.create({
		createdAt,
		endsAt,
		title: "Which map?",
		userId: new ObjectId(),
		...over,
	});
	const options = await VoteOptionModel.insertMany(
		["A", "B", "C"].map((text, position) => ({
			position,
			text,
			voteId: vote._id,
		}))
	);
	const [a = "", b = "", c = ""] = options.map((row) => String(row._id));
	const closesAt = new Date(endsAt.getTime() - 24 * HOUR);
	if (pool) {
		await VoteBetPoolModel.create({
			closesAt,
			createdAt,
			endsAt,
			openedBy: new ObjectId(),
			voteId: vote._id,
		});
	}
	return { a, b, c, closesAt, endsAt, id: String(vote._id) };
}

/** `count` normal votes of other players on an option. */
export const addBallots = (voteId: string, optionId: string, count: number) =>
	VoteResultModel.insertMany(
		Array.from({ length: count }, () => ({
			ballotIndex: 0,
			createdAt: new Date(),
			optionId: new ObjectId(optionId),
			reward: 0,
			userId: new ObjectId(),
			voteId: new ObjectId(voteId),
			votingTicket: false,
		}))
	);

export const betCoins = (
	user: TestUser,
	vote: SeededVote,
	optionId: string,
	coins: number,
	at?: Date
) =>
	placeVoteBet(
		player(user),
		vote.id,
		{ coins, optionId },
		at ? () => at : undefined
	);

export const coinsOf = async (user: TestUser) =>
	(await profileOf(user.id))?.luckycoins;

/** Ledger rows of a player: reason and coins, oldest first. */
export const ledgerOf = async (user: TestUser) =>
	(
		await LedgerEntryModel.find({ userId: user.userId }).sort({ _id: 1 }).lean()
	).map((row) => [row.reason, row.delta]);

export const poolOf = (voteId: string) =>
	VoteBetPoolModel.findOne({ voteId }).sort({ _id: -1 }).lean();
export const betOf = (user: TestUser, voteId: string) =>
	VoteBetModel.findOne({ userId: user.userId, voteId }).lean();

/** Just after the end of the vote, when the job runs. */
export const afterEnd = (vote: SeededVote) =>
	new Date(vote.endsAt.getTime() + 1000);

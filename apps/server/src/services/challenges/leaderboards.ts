// Who completed a challenge, and who completed a whole set
// (load_challenge_leaderboards.php).
import type {
	ChallengeLeaderboard,
	ChallengeLeaderboardRow,
	SetLeaderboard,
} from "@hype/contracts/challenges";
import {
	ChallengeModel,
	ChallengeSetModel,
	type mongoose,
	UserChallengeModel,
} from "@hype/db";

import {
	STEP_IN_PLAY,
	STEP_ON_HOLD,
} from "../game/challenges-contracts/game-fit";
import { ChallengeError } from "./errors";
import { isUnlocked, unescapeNewlines, unlockTime } from "./rules";
import { userViews } from "./views";

type Id = mongoose.Types.ObjectId;

/** Players per page of a leaderboard. */
export const CHALLENGE_BOARD_PAGE = 50;

export type {
	ChallengeLeaderboard,
	ChallengeLeaderboardRow,
	Leaderboard,
	SetLeaderboard,
} from "@hype/contracts/challenges";

export interface LeaderboardOptions {
	limit?: number;
	now?: Date;
	page?: number;
}

interface FinishedDoc {
	completedAt: Date | null;
	receivedAt: Date;
	userId: Id;
}

/** Who finished first is first; without a recorded date comes last (#1740). */
const FIRST_FINISHED: mongoose.PipelineStage.FacetPipelineStage[] = [
	{
		$addFields: {
			timeTaken: { $subtract: ["$completedAt", "$receivedAt"] },
			undated: { $eq: [{ $ifNull: ["$completedAt", null] }, null] },
		},
	},
	{
		$sort: {
			undated: 1,
			completedAt: 1,
			timeTaken: 1,
			_id: 1,
		},
	},
];

const time = (d: Date | null | undefined) => (d ? d.getTime() : 0);

/** One page of players in finishing order, `skip` places down the board. */
async function boardRows(
	docs: FinishedDoc[],
	skip: number
): Promise<ChallengeLeaderboardRow[]> {
	const users = await userViews(docs.map((r) => r.userId));
	return docs.map(({ completedAt, receivedAt, userId }, i) => ({
		completedAt: completedAt?.toISOString() ?? null,
		rank: skip + i + 1,
		timeTakenSeconds: completedAt
			? Math.max(0, Math.round((time(completedAt) - time(receivedAt)) / 1000))
			: null,
		user: users.get(String(userId)) ?? null,
	}));
}

/**
 * The players who completed a challenge, a page at a time: who finished first
 * is first, and completions without a recorded date come last (#1740).
 */
export async function challengeLeaderboard(
	challengeId: Id | string,
	{
		limit = CHALLENGE_BOARD_PAGE,
		now = new Date(),
		page = 1,
	}: LeaderboardOptions = {}
): Promise<ChallengeLeaderboard> {
	const challenge = await ChallengeModel.findById(challengeId).lean();
	const set = challenge
		? await ChallengeSetModel.findById(challenge.setId).lean()
		: null;
	// Hidden ("???") challenges and disabled/unreleased sets stay hidden.
	if (
		!(challenge && set && isUnlocked(set, now)) ||
		unlockTime(challenge.unlockAt) >= now.getTime()
	) {
		throw new ChallengeError("NOT_FOUND", { message: "Goal not found" });
	}
	const match = {
		challengeId: challenge._id,
		status: "completed" as const,
	};
	const skip = (page - 1) * limit;
	const [docs, participants] = await Promise.all([
		UserChallengeModel.aggregate<FinishedDoc>([
			{ $match: match },
			...FIRST_FINISHED,
			{ $skip: skip },
			{ $limit: limit },
		]),
		UserChallengeModel.countDocuments(match),
	]);
	return {
		description: unescapeNewlines(challenge.description ?? ""),
		id: String(challenge._id),
		name: challenge.name,
		participants,
		rows: await boardRows(docs, skip),
		type: "challenge",
	};
}

/**
 * Completed challenges that finish a set: the reward requirement of an
 * "any N of M" set (#1057), else every challenge (0 is all, -1 is no set
 * reward, and 1 is the legacy per-challenge marker, see rules.ts).
 */
export function setFinishTarget(requirement: number, total: number): number {
	return requirement > 1 && requirement < total ? requirement : total;
}

/**
 * The players who completed a whole campaign, a page at a time and ordered
 * like one step's board (#2020). A player finishes with the step that reached
 * the target, so "any N of M" ends at the Nth one; the time taken counts from
 * the first step they started.
 */
export async function setLeaderboard(
	setId: Id | string,
	{
		limit = CHALLENGE_BOARD_PAGE,
		now = new Date(),
		page = 1,
	}: LeaderboardOptions = {}
): Promise<SetLeaderboard> {
	const set = await ChallengeSetModel.findById(setId).lean();
	if (!(set && isUnlocked(set, now))) {
		throw new ChallengeError("NOT_FOUND", {
			message: "Campaign contract not found",
		});
	}
	const [inPlay, onHold] = await Promise.all([
		ChallengeModel.countDocuments({ ...STEP_IN_PLAY, setId: set._id }),
		ChallengeModel.distinct("_id", { ...STEP_ON_HOLD, setId: set._id }),
	]);
	// A campaign that ended keeps the board of the steps it had (#2000).
	const total = inPlay || onHold.length;
	const leftOut = inPlay > 0 ? onHold : [];
	const target = setFinishTarget(set.rewardRequirement ?? 0, total);
	const skip = (page - 1) * limit;
	const completed = { $eq: ["$status", "completed"] };
	// Without steps the target is 0, which nobody can have completed.
	const [result] =
		target > 0
			? await UserChallengeModel.aggregate<{
					count: { n: number }[];
					rows: FinishedDoc[];
				}>([
					{ $match: { challengeId: { $nin: leftOut }, setId: set._id } },
					{
						$group: {
							_id: "$userId",
							// No date (an old import) is null, which sorts first.
							dates: {
								$push: {
									$cond: [
										completed,
										{ $ifNull: ["$completedAt", null] },
										"$$REMOVE",
									],
								},
							},
							done: { $sum: { $cond: [completed, 1, 0] } },
							receivedAt: { $min: "$receivedAt" },
						},
					},
					{ $match: { done: { $gte: target } } },
					{
						$project: {
							completedAt: {
								$arrayElemAt: [
									{ $sortArray: { input: "$dates", sortBy: 1 } },
									target - 1,
								],
							},
							receivedAt: 1,
							userId: "$_id",
						},
					},
					{
						$facet: {
							count: [{ $count: "n" }],
							rows: [...FIRST_FINISHED, { $skip: skip }, { $limit: limit }],
						},
					},
				])
			: [];
	return {
		description: unescapeNewlines(set.description ?? ""),
		id: String(set._id),
		name: set.name,
		participants: result?.count[0]?.n ?? 0,
		rows: await boardRows(result?.rows ?? [], skip),
		type: "set",
	};
}

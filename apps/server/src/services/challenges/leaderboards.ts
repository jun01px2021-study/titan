// Who completed a challenge, and the per-set progress of every player
// (load_challenge_leaderboards.php).
import type {
	ChallengeLeaderboard,
	ChallengeLeaderboardRow,
	SetLeaderboard,
	SetLeaderboardRow,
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
import { isUnlocked, percent, unescapeNewlines, unlockTime } from "./rules";
import { userViews } from "./views";

type Id = mongoose.Types.ObjectId;

/** Players per page of a challenge's leaderboard. */
export const CHALLENGE_BOARD_PAGE = 50;

/**
 * Rows returned per set leaderboard (legacy returned every row). The ordering is
 * done in the database before the cap so the top of the ranking is always
 * complete; `participants` reports how many players there are in total.
 */
export const LEADERBOARD_MAX_ROWS = 500;

export type {
	ChallengeLeaderboard,
	ChallengeLeaderboardRow,
	Leaderboard,
	SetLeaderboard,
	SetLeaderboardRow,
} from "@hype/contracts/challenges";

export interface LeaderboardOptions {
	limit?: number;
	now?: Date;
}

interface FinishedDoc {
	completedAt: Date | null;
	receivedAt: Date;
	userId: Id;
}

const time = (d: Date | null | undefined) => (d ? d.getTime() : 0);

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
	}: LeaderboardOptions & { page?: number } = {}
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
			{
				$addFields: {
					timeTaken: { $subtract: ["$completedAt", "$receivedAt"] },
					undated: { $eq: [{ $ifNull: ["$completedAt", null] }, null] },
				},
			},
			{ $sort: { undated: 1, completedAt: 1, timeTaken: 1, _id: 1 } },
			{ $skip: skip },
			{ $limit: limit },
		]),
		UserChallengeModel.countDocuments(match),
	]);
	const users = await userViews(docs.map((r) => r.userId));
	const rows = docs.map(
		({ completedAt, receivedAt, userId }, i): ChallengeLeaderboardRow => ({
			completedAt: completedAt?.toISOString() ?? null,
			rank: skip + i + 1,
			timeTakenSeconds: completedAt
				? Math.max(0, Math.round((time(completedAt) - time(receivedAt)) / 1000))
				: null,
			user: users.get(String(userId)) ?? null,
		})
	);
	return {
		description: unescapeNewlines(challenge.description ?? ""),
		id: String(challenge._id),
		name: challenge.name,
		participants,
		rows,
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
 * One row per player that has any challenge of the set: completed / total
 * challenges. Ordered like legacy: status asc, progress desc, started asc.
 */
export async function setLeaderboard(
	setId: Id | string,
	{ limit = LEADERBOARD_MAX_ROWS, now = new Date() }: LeaderboardOptions = {}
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
	// Legacy order (in progress first, then progress desc, started asc), done in
	// Mongo before the cap so completed / top players are never cut off.
	const [result] = await UserChallengeModel.aggregate<{
		count: { n: number }[];
		rows: { _id: Id; completed: number; receivedAt: Date }[];
	}>([
		{ $match: { challengeId: { $nin: leftOut }, setId: set._id } },
		{
			$group: {
				_id: "$userId",
				completed: {
					$sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] },
				},
				receivedAt: { $min: "$receivedAt" },
			},
		},
		{
			$facet: {
				count: [{ $count: "n" }],
				rows: [
					{
						$addFields: {
							finished: { $gte: ["$completed", target] },
						},
					},
					{ $sort: { finished: 1, completed: -1, receivedAt: 1, _id: 1 } },
					{ $limit: limit },
				],
			},
		},
	]);
	const grouped = result?.rows ?? [];
	const participants = result?.count[0]?.n ?? 0;
	const users = await userViews(grouped.map((g) => g._id));
	const rows = grouped.map(
		(g): SetLeaderboardRow => ({
			completed: g.completed,
			percent: percent(g.completed, total),
			receivedAt: g.receivedAt.toISOString(),
			status: g.completed >= target ? "completed" : "in_progress",
			total,
			user: users.get(String(g._id)) ?? null,
		})
	);
	return {
		description: unescapeNewlines(set.description ?? ""),
		id: String(set._id),
		name: set.name,
		participants,
		rows,
		type: "set",
	};
}

// Campaign goals that count contracts turned in (#1628), the objective
// `contract_turnin` (./mode-modules.ts). A season's reward, like Santa Hat
// 2026, is a campaign with such a goal: staff make the next one in the
// Challenge Factory, without code.
//
// The number is never a counter of its own. It is read from the player's
// contract runs, every time: the ones rewarded between the campaign's start
// and its end. So contracts turned in before the campaign was made count, and
// running this again changes nothing. Player jobs and team contracts do not
// count. A campaign with an event code, or one that needs another campaign
// first, counts from the moment the player has it.
//
// Two callers: the turn-in itself, in its transaction (`countTurnIn`), and a
// job (`syncTurnInGoals`) for everyone whose turn-ins the campaign missed.
import {
	ChallengeCategoryModel,
	ChallengeModel,
	ChallengeRequirementModel,
	ChallengeSetModel,
	ChallengeUserStateModel,
	CONTRACT_KINDS,
	ContractModel,
	ContractRunModel,
	LawModuleModel,
	type mongoose,
	ProfileModel,
	UserChallengeModel,
} from "@hype/db";

import { logEvent } from "../../lib/request-log";
import { completeChallenge } from "../game/challenges-contracts/challenges";
import type { EventCtx } from "../game/core/registry";
import { runSiteAction } from "../game/core/site-ctx";
import { CONTRACT_TURN_IN } from "./mode-modules";
import { isLive, startsOnItsOwn, unlockTime } from "./rules";

type Id = mongoose.Types.ObjectId;
type Session = mongoose.ClientSession;

/** Players one job run brings up to date; the next run takes the rest. */
const BATCH = 500;

interface TurnInGoal {
	challenge: { _id: Id; name: string; points: number };
	/** Contracts turned in from here on count (epoch ms). */
	from: number;
	/** Every player has it without doing anything. */
	open: boolean;
	set: { _id: Id; name: string };
	/** Contracts turned in from here on no longer count. */
	until: number;
}

interface GoalRow {
	_id: Id;
	challengeId: Id;
	progress: number;
	receivedAt?: Date | null;
	status: string;
}

const pointsOf = ({ challenge }: TurnInGoal) =>
	Math.max(1, Math.floor(challenge.points));

/** The turn-in goals of campaigns that are live at `now`. */
async function liveGoals(now: Date, session?: Session): Promise<TurnInGoal[]> {
	const opts = { session };
	const module = await LawModuleModel.findOne(
		{ code: CONTRACT_TURN_IN },
		{ _id: 1 },
		opts
	).lean();
	if (!module) {
		return [];
	}
	const challenges = await ChallengeModel.find(
		{ lawModuleId: module._id },
		{ name: 1, points: 1, setId: 1, unlockAt: 1 },
		opts
	).lean();
	if (challenges.length === 0) {
		return [];
	}
	const setIds = challenges.map((c) => c.setId);
	const [sets, needs] = await Promise.all([
		// The campaign of an event counts on the event's server only.
		ChallengeSetModel.find(
			{ _id: { $in: setIds }, enabled: true, eventId: null },
			{
				categoryId: 1,
				code: 1,
				enabled: 1,
				eventId: 1,
				expiresAt: 1,
				freeAt: 1,
				gemPrice: 1,
				name: 1,
				unlockAt: 1,
			},
			opts
		).lean(),
		ChallengeRequirementModel.find(
			{ setId: { $in: setIds } },
			{ setId: 1 },
			opts
		).lean(),
	]);
	const categories = await ChallengeCategoryModel.find(
		{ _id: { $in: sets.map((s) => s.categoryId) }, enabled: true },
		{ _id: 1 },
		opts
	).lean();
	const shown = new Set(categories.map((c) => String(c._id)));
	const gated = new Set(needs.map((r) => String(r.setId)));
	const byId = new Map(sets.map((s) => [String(s._id), s]));
	return challenges.flatMap((challenge) => {
		const set = byId.get(String(challenge.setId));
		const from = Math.max(
			unlockTime(set?.unlockAt),
			unlockTime(challenge.unlockAt)
		);
		if (!(set && isLive(set, now)) || from > now.getTime()) {
			return [];
		}
		return [
			{
				challenge: {
					_id: challenge._id,
					name: challenge.name,
					points: challenge.points,
				},
				from,
				open:
					startsOnItsOwn(set, now) &&
					shown.has(String(set.categoryId)) &&
					!gated.has(String(set._id)),
				set: { _id: set._id, name: set.name },
				until: set.expiresAt?.getTime() ?? Number.POSITIVE_INFINITY,
			},
		];
	});
}

/**
 * When each player turned in contracts, over the time `goals` cover: one
 * player's, or everyone's. A contract staff deleted since still counts.
 */
async function turnInTimes(
	goals: readonly TurnInGoal[],
	userId?: Id,
	session?: Session
): Promise<Map<string, number[]>> {
	const from = Math.min(...goals.map((g) => g.from));
	const rows = await ContractRunModel.aggregate<{
		_id: { contract: Id; user: Id };
		at: Date[];
	}>(
		[
			{
				$match: {
					rewardedAt: { $gte: new Date(from) },
					status: "rewarded",
					userId: userId ?? { $ne: null },
				},
			},
			{
				$group: {
					_id: { contract: "$contractId", user: "$userId" },
					at: { $push: "$rewardedAt" },
				},
			},
		],
		{ session }
	);
	if (rows.length === 0) {
		return new Map();
	}
	const others = await ContractModel.find(
		{
			_id: { $in: rows.map((row) => row._id.contract) },
			kind: { $in: [...CONTRACT_KINDS] },
		},
		{ _id: 1 },
		{ session }
	).lean();
	const skipped = new Set(others.map((c) => String(c._id)));
	const times = new Map<string, number[]>();
	for (const { _id, at } of rows) {
		if (skipped.has(String(_id.contract))) {
			continue;
		}
		const user = String(_id.user);
		const list = times.get(user) ?? [];
		list.push(...at.map((date) => date.getTime()));
		times.set(user, list);
	}
	return times;
}

/** Contracts that count for `goal`, no more than it asks for. */
function countFor(
	goal: TurnInGoal,
	row: GoalRow | undefined,
	times: readonly number[]
): number {
	const from = goal.open
		? goal.from
		: Math.max(goal.from, row?.receivedAt?.getTime() ?? goal.from);
	const done = times.filter((at) => at >= from && at < goal.until).length;
	return Math.min(pointsOf(goal), done);
}

/** Gives the player the open goals they have no row for. */
async function startOpenGoals(
	ctx: EventCtx,
	userId: Id,
	goals: readonly TurnInGoal[]
): Promise<void> {
	const open = goals.filter((goal) => goal.open);
	if (open.length === 0) {
		return;
	}
	await UserChallengeModel.bulkWrite(
		open.map(({ challenge, set }) => ({
			updateOne: {
				filter: { challengeId: challenge._id, userId },
				update: {
					$setOnInsert: {
						completedAt: null,
						pinned: false,
						progress: 0,
						receivedAt: ctx.occurredAt,
						setId: set._id,
						status: "active",
						steamId: ctx.steamId as string,
					},
				},
				upsert: true,
			},
		})),
		{ ordered: true, session: ctx.session }
	);
}

/**
 * Brings the player's turn-in goals up to their contract runs, in the
 * caller's transaction. A goal that is reached completes like any other: its
 * rewards, the campaign's bonus and the notice.
 */
export async function countTurnIn(ctx: EventCtx, userId: Id): Promise<void> {
	const { session, steamId } = ctx;
	const goals = await liveGoals(ctx.occurredAt, session);
	if (goals.length === 0 || !steamId) {
		return;
	}
	// Two turn-ins of one player at the same moment each see only their own
	// run. This write makes them conflict: the later one runs again and
	// counts both.
	await ChallengeUserStateModel.updateOne(
		{ userId },
		{ $inc: { version: 1 }, $setOnInsert: { userId } },
		{ session, upsert: true }
	);
	await startOpenGoals(ctx, userId, goals);
	const rows = await UserChallengeModel.find(
		{
			challengeId: { $in: goals.map((g) => g.challenge._id) },
			status: "active",
			userId,
		},
		{ challengeId: 1, progress: 1, receivedAt: 1, status: 1 },
		{ session }
	).lean<GoalRow[]>();
	if (rows.length === 0) {
		return;
	}
	const times =
		(await turnInTimes(goals, userId, session)).get(String(userId)) ?? [];
	const rowOf = new Map(rows.map((row) => [String(row.challengeId), row]));
	for (const goal of goals) {
		const row = rowOf.get(String(goal.challenge._id));
		const done = countFor(goal, row, times);
		if (!row || done <= row.progress) {
			continue;
		}
		if (done >= pointsOf(goal)) {
			// biome-ignore lint/performance/noAwaitInLoops: completions are ordered in one transaction
			await completeChallenge(ctx, userId, { ...goal, row });
		} else {
			await UserChallengeModel.updateOne(
				{ _id: row._id, progress: { $lt: done }, status: "active" },
				{ $set: { progress: done } },
				{ session }
			);
		}
	}
	ctx.touch(steamId, "challenges");
}

/** Players whose rows say less than their contract runs. */
async function playersBehind(goals: readonly TurnInGoal[]): Promise<string[]> {
	const times = await turnInTimes(goals);
	const rows = await UserChallengeModel.find(
		{
			challengeId: { $in: goals.map((g) => g.challenge._id) },
			userId: { $in: [...times.keys()] },
		},
		{ challengeId: 1, progress: 1, receivedAt: 1, status: 1, userId: 1 }
	).lean<(GoalRow & { userId: Id })[]>();
	const rowOf = new Map(
		rows.map((row) => [`${row.userId}:${row.challengeId}`, row])
	);
	const behind = (user: string, at: number[]) =>
		goals.some((goal) => {
			const row = rowOf.get(`${user}:${goal.challenge._id}`);
			if (row ? row.status !== "active" : !goal.open) {
				return false;
			}
			return countFor(goal, row, at) > (row?.progress ?? 0);
		});
	return [...times].filter(([user, at]) => behind(user, at)).map(([id]) => id);
}

/**
 * Everyone's turn-in goals, for contracts turned in before the campaign was
 * made or while the player was away. One transaction per player, and none for
 * a player who is up to date. A player it fails for is taken up by the next
 * run.
 */
export async function syncTurnInGoals(
	now = new Date(),
	signal?: AbortSignal
): Promise<{ failed: number; players: number }> {
	const out = { failed: 0, players: 0 };
	const goals = await liveGoals(now);
	const [first] = goals;
	if (!first) {
		return out;
	}
	const profiles = await ProfileModel.find(
		{
			steamId: { $gt: "" },
			userId: { $in: await playersBehind(goals) },
		},
		{ userId: 1 }
	)
		.limit(BATCH)
		.lean<{ userId: Id }[]>();
	for (const { userId } of profiles) {
		if (signal?.aborted) {
			break;
		}
		try {
			// biome-ignore lint/performance/noAwaitInLoops: one short transaction per player, so one failure undoes one player
			await runSiteAction(
				{
					ledgerRef: { id: first.set._id, type: "ChallengeSet" },
					now,
					type: "site.challenges.turnIns",
					userId,
				},
				(ctx) => countTurnIn(ctx, userId)
			);
			out.players += 1;
		} catch (error) {
			out.failed += 1;
			logEvent("warn", { action: "challenges.turn_in_goals_failed" }, error);
		}
	}
	return out;
}

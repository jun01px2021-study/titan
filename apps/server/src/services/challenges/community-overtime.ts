// Overtime (#1970): a community contract whose goal is met before its week ends
// goes on until the week ends. Every point after the goal fills the stages of
// @hype/contracts/community-overtime, and each stage pays everyone who earned
// a point in Overtime.
//
// A stage is claimed by raising `overtime.reached` on the week, in the one
// transaction that also writes a `community_overtime_rewards` row per player
// (unique per week, player and stage) and queues the chat line. Then each row
// is paid (./community-overtime-pay.ts) in a transaction of its own, claimed from "pending" to "paid" with
// its chests and notification. A retry, a second run or a restart finds no
// stage and no pending row, and pays nothing more.
//
// A player who first helps after a stage gets it when the week ends:
// `closeOvertime`, from the payout job (./community-payout.ts) once the late
// points are in, writes every row still missing. Banned and deleted accounts
// get a "skipped" row then; accounts left out of the seasons get none.
//
// What a player earned in Overtime is their points above `overtimeBase`, which
// is set for everyone in the transaction that starts Overtime. So a week that
// was over its goal when this went live starts at 0 for everyone.
import type { CommunityOvertimeTarget } from "@hype/contracts/community-overtime";
import {
	CommunityChallengeContributionModel,
	CommunityChallengeWeekModel,
	CommunityOvertimeRewardModel,
	type mongoose,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { queueInGameBroadcast } from "../casino/common";
import { seasonExcludedIds } from "../progression/seasons/excluded";
import { type Place, skipsOf } from "../progression/seasons/rewards";

import { payRows } from "./community-overtime-pay";
import { startForRunningWeek } from "./community-overtime-start";
import {
	hasNewStage,
	type OvertimeWeek,
	overtimeStageLine,
	ownOvertimePoints,
	reachedOf,
	targetsOf,
} from "./community-overtime-view";
import { accountsOf } from "./community-recipients";

type Id = mongoose.Types.ObjectId;
type Session = mongoose.ClientSession;

/* --------------------------------- stages --------------------------------- */

interface Helper {
	points: number;
	skip: "banned" | "deleted" | "excluded" | null;
	steamId: string;
	userId: Id | null;
}

/** Everyone with a point of Overtime, without the accounts left out. */
async function overtimeHelpers(
	weekId: Id,
	excluded: ReadonlySet<string>,
	now: Date,
	session: Session
): Promise<Helper[]> {
	const rows = await CommunityChallengeContributionModel.find(
		{
			$expr: { $gt: ["$points", { $ifNull: ["$overtimeBase", 0] }] },
			weekId,
		},
		{ overtimeBase: 1, points: 1, steamId: 1, userId: 1 }
	)
		.session(session)
		.lean();
	const helpers = rows.filter((row) => ownOvertimePoints(row) > 0);
	const accounts = await accountsOf(helpers, session);
	const skips = await skipsOf(
		helpers.flatMap((h): Place[] => {
			const userId = accounts.get(h.steamId);
			return userId ? [{ rank: 0, steamId: h.steamId, userId }] : [];
		}),
		now
	);
	return helpers.flatMap((h) => {
		const userId = accounts.get(h.steamId) ?? null;
		if (userId && excluded.has(String(userId))) {
			return [];
		}
		return [
			{
				points: ownOvertimePoints(h),
				skip: userId ? (skips.get(String(userId)) ?? null) : "deleted",
				steamId: h.steamId,
				userId,
			},
		];
	});
}

const rewardRow = (
	weekId: Id,
	{ points, skip, steamId, userId }: Helper,
	{ chests, stage }: CommunityOvertimeTarget
) => ({
	chests: chests.map((c) => ({ ...c })),
	points,
	...(skip ? { skip } : {}),
	stage,
	status: skip ? ("skipped" as const) : ("pending" as const),
	steamId,
	...(userId ? { userId } : {}),
	weekId,
});

const readWeek = (id: Id | string) =>
	CommunityChallengeWeekModel.findById(id).lean<OvertimeWeek>().exec();

const excludedIds = async () =>
	new Set((await seasonExcludedIds({ fresh: true })).map(String));

/** Claim the stages the points reach now, with a row for each player. */
async function claimStages(week: OvertimeWeek, now: Date): Promise<number> {
	const before = week.overtime?.reached ?? 0;
	const reached = reachedOf(week);
	if (!hasNewStage(week)) {
		return 0;
	}
	const targets = targetsOf(week);
	const excluded = await excludedIds();
	return await withTransaction(async (session) => {
		const claimed = await CommunityChallengeWeekModel.updateOne(
			{
				_id: week._id,
				"overtime.closedAt": null,
				"overtime.reached": before,
			},
			{ $set: { "overtime.reached": reached } },
			{ session }
		);
		if (claimed.modifiedCount === 0) {
			return 0;
		}
		// Who cannot be paid now is looked at again when the week ends.
		const helpers = (
			await overtimeHelpers(week._id, excluded, now, session)
		).filter((h) => !h.skip);
		const rows = targets
			.slice(before, reached)
			.flatMap((stage) => helpers.map((h) => rewardRow(week._id, h, stage)));
		if (rows.length > 0) {
			await CommunityOvertimeRewardModel.insertMany(rows, { session });
		}
		if (week.expiresAt > now) {
			await queueInGameBroadcast(
				{ chat: overtimeStageLine(targets, before, reached) },
				session
			);
		}
		return reached - before;
	});
}

/**
 * The week is over and its late points are in: count the last stages, and
 * write the rows of everyone who first helped after a stage. Once.
 */
async function claimClose(week: OvertimeWeek, now: Date): Promise<void> {
	const excluded = await excludedIds();
	await withTransaction(async (session) => {
		const claimed = await CommunityChallengeWeekModel.findOneAndUpdate(
			{
				_id: week._id,
				overtime: { $ne: null },
				"overtime.closedAt": null,
			},
			{ $set: { "overtime.closedAt": now } },
			{ returnDocument: "after", session }
		)
			.lean<OvertimeWeek>()
			.exec();
		if (!claimed) {
			return;
		}
		const reached = Math.max(
			reachedOf(claimed),
			claimed.overtime?.reached ?? 0
		);
		if (reached === 0) {
			return;
		}
		await CommunityChallengeWeekModel.updateOne(
			{ _id: week._id },
			{ $set: { "overtime.reached": reached } },
			{ session }
		);
		const written = await CommunityOvertimeRewardModel.find(
			{ weekId: week._id },
			{ stage: 1, steamId: 1 }
		)
			.session(session)
			.lean();
		const has = new Set(written.map((r) => `${r.steamId}:${r.stage}`));
		const helpers = await overtimeHelpers(week._id, excluded, now, session);
		const rows = targetsOf(claimed)
			.slice(0, reached)
			.flatMap((stage) =>
				helpers
					.filter((h) => !has.has(`${h.steamId}:${stage.stage}`))
					.map((h) => rewardRow(week._id, h, stage))
			);
		if (rows.length > 0) {
			await CommunityOvertimeRewardModel.insertMany(rows, { session });
		}
	});
}

/* ---------------------------------- runs ---------------------------------- */

export interface OvertimeRun {
	/** Rewards paid by this run. */
	paid: number;
	/** Stages this run was the first to see. */
	reached: number;
}

/** Count the stages of a week in Overtime and pay the new ones. Safe to run twice. */
export async function syncOvertime(
	weekId: Id | string,
	now = new Date(),
	signal?: AbortSignal
): Promise<OvertimeRun> {
	const week = await readWeek(weekId);
	if (!week?.overtime) {
		return { paid: 0, reached: 0 };
	}
	const reached = await claimStages(week, now);
	return { paid: await payRows(week, now, signal), reached };
}

/**
 * End a finished week's Overtime and pay what is still owed. `done` is false
 * while a reward still waits, so the week is not settled yet.
 */
export async function closeOvertime(
	weekId: Id,
	now: Date,
	signal?: AbortSignal
): Promise<{ done: boolean; paid: number }> {
	const week = await readWeek(weekId);
	if (!week?.overtime) {
		return { done: true, paid: 0 };
	}
	if (!week.overtime.closedAt) {
		await claimClose(week, now);
	}
	const paid = await payRows(week, now, signal);
	const left = await CommunityOvertimeRewardModel.exists({
		status: "pending",
		weekId,
	});
	return { done: !left, paid };
}

/**
 * The job's look at the running week: start Overtime when its goal was met
 * without it, and pay a stage that an interrupted run left behind.
 */
export async function runOvertime({
	now = new Date(),
	signal,
}: {
	now?: Date;
	signal?: AbortSignal;
} = {}): Promise<OvertimeRun & { started: boolean }> {
	const started = await startForRunningWeek(now);
	const weeks = await CommunityChallengeWeekModel.find(
		{ expiresAt: { $gt: now }, overtime: { $ne: null } },
		{ _id: 1 }
	)
		.lean<{ _id: Id }[]>()
		.exec();
	const total = { paid: 0, reached: 0, started };
	for (const { _id } of weeks) {
		// biome-ignore lint/performance/noAwaitInLoops: one week at a time
		const run = await syncOvertime(_id, now, signal);
		total.paid += run.paid;
		total.reached += run.reached;
	}
	return total;
}

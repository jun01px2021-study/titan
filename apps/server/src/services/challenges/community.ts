// Weekly community challenges (communitychallenge_refresh.php,
// communitychallenge_complete.php) + read models for the hub and the feed.
import type { CommunityPart, CommunityWeek } from "@hype/contracts/challenges";
import {
	communityBonusPromise,
	communityBonusStarted,
} from "@hype/contracts/community-bonus";
import {
	communityGoalText,
	communityMultiplier,
	communityMultiplierText,
	communityTopText,
} from "@hype/contracts/community-rewards";
import { toldTask } from "@hype/contracts/law-bots";
import {
	ActivityModel,
	CommunityChallengeContributionModel,
	CommunityChallengeModel,
	CommunityChallengeWeekModel,
	GameCommunityLawModel,
	type mongoose,
} from "@hype/db";
import { randomInt } from "@hype/db/lib/fair";
import { withTransaction } from "@hype/db/lib/tx";

import { contractsConfig } from "../game/challenges-contracts/config";
import { filterOf } from "../game/challenges-contracts/law";
import {
	seasonExcludedIds,
	withoutExcluded,
} from "../progression/seasons/excluded";

import {
	bonusOf,
	communityBonusView,
	startCommunityBonus,
} from "./community-bonus";
import { goalChestItems, grantGoalReward } from "./community-chests";
import { weekName } from "./community-goal";
import { GOAL_FIELDS, planWeekGoal } from "./community-goal-data";
import { rollCommunityMultiplier } from "./community-multiplier";
import { announceOvertime, openOvertime } from "./community-overtime-start";
import {
	nextOvertimeStages,
	overtimeView,
	ownOvertimePoints,
	type StoredOvertime,
} from "./community-overtime-view";
import { chestRecipients } from "./community-recipients";
import { announce } from "./discord";
import { nextWednesday, percent } from "./rules";
import { stepRules } from "./step-rules";
import { userViews } from "./views";

type Id = mongoose.Types.ObjectId;

export type CommunityWeekView = CommunityWeek;

const TOP_CONTRIBUTORS = 10;

/* ------------------------------- read side -------------------------------- */

type WeekDoc = NonNullable<
	Awaited<ReturnType<typeof CommunityChallengeWeekModel.findOne>>
>;

/** The best players of a week. Accounts staff left out of the seasons hold no place here either. */
async function topOf(weekId: Id): Promise<CommunityWeek["topContributors"]> {
	const ranked = withoutExcluded(await seasonExcludedIds());
	const top = await CommunityChallengeContributionModel.find(
		{ ...ranked, weekId },
		{ points: 1, userId: 1 }
	)
		.sort({ points: -1, _id: 1 })
		.limit(TOP_CONTRIBUTORS)
		.lean();
	const users = await userViews(top.map((t) => t.userId));
	return top.map((t) => ({
		points: t.points,
		user: t.userId ? (users.get(String(t.userId)) ?? null) : null,
	}));
}

async function toView(
	week: Pick<
		WeekDoc,
		| "_id"
		| "bonus"
		| "challengeId"
		| "completedAt"
		| "expiresAt"
		| "goal"
		| "progress"
		| "rewardMultiplier"
		| "rewardsByPlace"
		| "startedAt"
		| "status"
		| "week"
	> & { overtime?: StoredOvertime | null }
): Promise<CommunityWeekView> {
	// The best players do not wait for the count of all helpers (#1459).
	const [challenge, law, participants, topContributors, bonus] =
		await Promise.all([
			CommunityChallengeModel.findById(week.challengeId, {
				name: 1,
				points: 1,
			}).lean(),
			GameCommunityLawModel.findOne(
				{ challengeId: week.challengeId },
				{ filter: 1, module: 1 }
			).lean(),
			CommunityChallengeContributionModel.countDocuments({ weekId: week._id }),
			topOf(week._id),
			communityBonusView(week),
		]);
	// The name says who counts, as the game shows it (#1607).
	const challengeName = toldTask({
		filter: filterOf({ filter: law?.filter }),
		module: law?.module ?? "",
		text: weekName(challenge, week.goal),
	});
	return {
		bonus,
		challengeName,
		completedAt: week.completedAt ? week.completedAt.toISOString() : null,
		expiresAt: week.expiresAt.toISOString(),
		goal: week.goal,
		id: String(week._id),
		overtime: overtimeView(week),
		participants,
		percent: percent(week.progress, week.goal),
		progress: week.progress,
		rewardMultiplier: communityMultiplier(week.rewardMultiplier),
		rewardsByPlace: week.rewardsByPlace === true,
		rules: stepRules({ filter: law?.filter }),
		startedAt: week.startedAt.toISOString(),
		status: week.status as "active" | "completed",
		topContributors,
		week: week.week,
	};
}

/** Latest week that has not expired yet (legacy: challenge_expire >= now ORDER BY id DESC). */
export async function currentCommunityWeek(now = new Date()) {
	const week = await CommunityChallengeWeekModel.findOne({
		expiresAt: { $gte: now },
	})
		.sort({ week: -1 })
		.lean();
	return week ? toView(week) : null;
}

/**
 * The viewer's own part of a week: their points and place (null at 0 points,
 * and for an account staff left out of the seasons: it holds no place).
 * Every player with points gets the Legendary chest when the goal is met.
 */
export async function communityPartOf(
	weekId: string,
	steamId: string
): Promise<CommunityPart> {
	const [row, inOvertime] = await Promise.all([
		CommunityChallengeContributionModel.findOne(
			{ steamId, weekId },
			{ overtimeBase: 1, points: 1, userId: 1 }
		).lean(),
		CommunityChallengeWeekModel.exists({
			_id: weekId,
			overtime: { $ne: null },
		}),
	]);
	const points = Math.max(0, Math.floor(row?.points ?? 0));
	const overtime = inOvertime
		? { overtimePoints: row ? ownOvertimePoints(row) : 0 }
		: {};
	if (points <= 0) {
		return { ...overtime, points: 0, rank: null };
	}
	const excluded = await seasonExcludedIds();
	if (excluded.some((id) => String(id) === String(row?.userId))) {
		return { ...overtime, points, rank: null };
	}
	const ahead = await CommunityChallengeContributionModel.countDocuments({
		...withoutExcluded(excluded),
		points: { $gt: row?.points ?? 0 },
		weekId,
	});
	return { ...overtime, points, rank: ahead + 1 };
}

export async function communityWeekByNumber(weekNumber: number) {
	const week = await CommunityChallengeWeekModel.findOne({
		week: weekNumber,
	}).lean();
	return week ? toView(week) : null;
}

/* ------------------------------- jobs ------------------------------------- */

export type RefreshResult =
	| { created: false; reason: "active-week" | "empty-pool" | "race" }
	| { created: true; week: number; weekId: string };

/**
 * Start the next weekly community challenge when no week is running.
 * Picks a random enabled challenge different from the previous one, with a
 * goal made from last week's players (./community-goal.ts); the week runs
 * until next Wednesday 00:00 UTC. Idempotent: `week` is unique, and a running
 * week short-circuits. The week's reward multiplier (#148) is rolled here and
 * stored with it: only the run that creates the week keeps its roll.
 */
export async function refreshCommunityChallenge(
	now = new Date()
): Promise<RefreshResult> {
	const running = await CommunityChallengeWeekModel.exists({
		expiresAt: { $gt: now },
	});
	if (running) {
		return { created: false, reason: "active-week" };
	}
	const latest = await CommunityChallengeWeekModel.findOne({})
		.sort({ week: -1 })
		.lean();
	let pool = await CommunityChallengeModel.find(
		{
			disabled: false,
			...(latest ? { _id: { $ne: latest.challengeId } } : {}),
		},
		GOAL_FIELDS
	).lean();
	if (pool.length === 0) {
		// Only one enabled challenge: legacy would have failed; repeat it instead.
		pool = await CommunityChallengeModel.find(
			{ disabled: false },
			GOAL_FIELDS
		).lean();
	}
	if (pool.length === 0) {
		return { created: false, reason: "empty-pool" };
	}
	const picked = pool[randomInt(0, pool.length)];
	if (!picked) {
		return { created: false, reason: "empty-pool" };
	}
	const weekNumber = (latest?.week ?? 0) + 1;
	const expiresAt = nextWednesday(now);
	const { goal, numbers, source } = await planWeekGoal(picked, now, expiresAt);
	const name = weekName(picked, goal);
	const bonus = bonusOf(picked.bonus);
	const rewardMultiplier = rollCommunityMultiplier(await contractsConfig());
	const overtimeStages = await nextOvertimeStages();
	let weekId: Id;
	try {
		weekId = await withTransaction(async (session) => {
			const [doc] = await CommunityChallengeWeekModel.create(
				[
					{
						bonus,
						challengeId: picked._id,
						expiresAt,
						goal,
						goalNumbers: numbers,
						goalSource: source,
						overtimeStages,
						progress: 0,
						rewardMultiplier,
						rewardsByPlace: true,
						startedAt: now,
						status: "active",
						week: weekNumber,
					},
				],
				{ session }
			);
			if (!doc) {
				throw new Error("insert failed");
			}
			// Legacy activity post type 16 (new community challenge).
			await ActivityModel.create(
				[
					{
						createdAt: now,
						payload: {
							byPlace: true,
							goal,
							name,
							week: weekNumber,
						},
						refId: String(doc._id),
						refType: "CommunityChallengeWeek",
						type: "challenges.community.started",
					},
				],
				{ session }
			);
			return doc._id;
		});
	} catch (error) {
		if ((error as { code?: number }).code === 11_000) {
			return { created: false, reason: "race" };
		}
		throw error;
	}
	const extra = communityMultiplierText(rewardMultiplier);
	announce({
		description: `**${name} (${goal.toLocaleString("en-US")})**\nA new community goal has started. ${extra ? `**${extra} this week!** ` : ""}Everyone who helps gets ${communityGoalText(rewardMultiplier)} when the goal is met. ${communityTopText(rewardMultiplier)}${bonus ? `\n${communityBonusPromise(bonus)}` : ""}`,
		thumbnail: "https://media2.giphy.com/media/26DNj3iQi58mrvTDW/giphy.gif",
		title: `Community goal: week ${weekNumber}`,
	});
	return { created: true, week: weekNumber, weekId: String(weekId) };
}

export type CompleteResult =
	| { completed: false; reason: "no-week" | "not-reached" | "already" }
	| { completed: true; rewarded: number; week: number };

/**
 * Complete the current week when its progress reached the goal: every
 * participant gets one Legendary chest (store item 2518), times the multiplier
 * stored on the week, and a notification,
 * the week is marked completed and announced. One transaction; the week is
 * claimed with a conditional update so running twice rewards nobody twice.
 * The bonus staff set for it starts with the same claim (./community-bonus.ts).
 * What the better places get on top is paid when the week ends
 * (./community-payout.ts). A week that still runs goes into Overtime with the
 * same claim (#1970, ./community-overtime.ts).
 */
export async function completeCommunityChallenge(
	now = new Date()
): Promise<CompleteResult> {
	return await completeWeek(
		await CommunityChallengeWeekModel.findOne({
			expiresAt: { $gte: now },
		})
			.sort({ week: -1 })
			.lean(),
		"goal",
		now
	);
}

/**
 * The same for one week, also after its end: late points can meet the goal.
 * While it runs this is a goal staff lowered, so Overtime counts from now.
 */
export async function completeCommunityWeek(
	weekId: Id,
	now = new Date()
): Promise<CompleteResult> {
	return await completeWeek(
		await CommunityChallengeWeekModel.findById(weekId).lean(),
		"now",
		now
	);
}

async function completeWeek(
	current: Pick<
		WeekDoc,
		| "_id"
		| "challengeId"
		| "goal"
		| "progress"
		| "rewardMultiplier"
		| "rewardsByPlace"
		| "status"
		| "week"
	> | null,
	countFrom: "goal" | "now",
	now: Date
): Promise<CompleteResult> {
	if (!current) {
		return { completed: false, reason: "no-week" };
	}
	const byPlace = current.rewardsByPlace === true;
	if (current.status !== "active") {
		return { completed: false, reason: "already" };
	}
	if (current.progress < current.goal) {
		return { completed: false, reason: "not-reached" };
	}
	const multiplier = communityMultiplier(current.rewardMultiplier);
	const items = await goalChestItems(multiplier);
	const challenge = await CommunityChallengeModel.findById(
		current.challengeId,
		{ name: 1, points: 1 }
	).lean();
	const name = weekName(challenge, current.goal);

	const result = await withTransaction(async (session) => {
		const claimed = await CommunityChallengeWeekModel.findOneAndUpdate(
			{
				_id: current._id,
				$expr: { $gte: ["$progress", "$goal"] },
				status: "active",
			},
			{ $set: { completedAt: now, status: "completed" } },
			{ returnDocument: "after", session }
		).lean();
		if (!claimed) {
			return null;
		}
		const list = await chestRecipients(current, session, now);
		if (list.length > 0) {
			await grantGoalReward(
				list,
				{ _id: current._id, byPlace, multiplier, week: current.week },
				items,
				session,
				now
			);
		}
		await CommunityChallengeContributionModel.updateMany(
			{
				rewardedAt: null,
				weekId: current._id,
				// By place: who got no chest now is looked at again at the end.
				...(byPlace ? { steamId: { $in: list.map((r) => r.steamId) } } : {}),
			},
			{ $set: { rewardedAt: now } },
			{ session }
		);
		const bonus = await startCommunityBonus(claimed, now, session);
		// Legacy activity post type 17 (community challenge completed).
		await ActivityModel.create(
			[
				{
					createdAt: now,
					payload: {
						...(bonus ? { bonus: communityBonusStarted(bonus) } : {}),
						...(byPlace ? { byPlace: true } : {}),
						goal: current.goal,
						name,
						rewarded: list.length,
						week: current.week,
					},
					refId: String(current._id),
					refType: "CommunityChallengeWeek",
					type: "challenges.community.completed",
				},
			],
			{ session }
		);
		const overtime = await openOvertime(
			claimed,
			{ countFrom, name },
			now,
			session
		);
		return {
			bonus,
			overtime: overtime ? claimed : null,
			rewarded: list.length,
		};
	});
	if (result === null) {
		return { completed: false, reason: "already" };
	}
	announce({
		description: `**${name} (${current.goal.toLocaleString("en-US")})**\nThe community goal for this week has been completed. ${multiplier > 1 ? `Everyone who contributed to the goal got ${communityGoalText(multiplier)} (x${multiplier} this week).` : "Everyone who contributed to the goal has been rewarded."}${byPlace ? ` ${communityTopText(multiplier)}` : ""}${result.bonus ? `\n${communityBonusStarted(result.bonus)}` : ""}`,
		thumbnail: "https://emoji.gg/assets/emoji/8777_Approval.gif",
		title: `Community goal complete: week ${current.week}`,
	});
	if (result.overtime) {
		announceOvertime(result.overtime, name);
	}
	return {
		completed: true,
		rewarded: result.rewarded,
		week: current.week,
	};
}

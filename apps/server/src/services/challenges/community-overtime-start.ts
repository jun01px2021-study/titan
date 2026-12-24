// The start of Overtime (#1970), once per week: in the transaction that met the
// goal, or from the job for a week whose goal was met before there was any.
import {
	communityOvertimeTargets,
	overtimeStageText,
} from "@hype/contracts/community-overtime";
import { communityMultiplier } from "@hype/contracts/community-rewards";
import {
	ActivityModel,
	CommunityChallengeContributionModel,
	CommunityChallengeModel,
	CommunityChallengeWeekModel,
	GameCommunityDeltaModel,
	type mongoose,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { queueInGameBroadcast } from "../casino/common";

import { weekName } from "./community-goal";
import {
	type OvertimeWeek,
	overtimeStagesOf,
	overtimeStartLine,
	targetsOf,
} from "./community-overtime-view";
import { announce } from "./discord";

type Id = mongoose.Types.ObjectId;
type Session = mongoose.ClientSession;

/** The server command that plays TF2's own "Overtime!" line (titan-challenges). */
const ANNOUNCER_COMMAND = "sm_community_overtime";

/** Points that servers sent and the week does not count yet. */
async function unfoldedPoints(weekId: Id, session: Session): Promise<number> {
	const [row] = await GameCommunityDeltaModel.aggregate<{ points: number }>([
		{ $match: { weekId } },
		{ $group: { _id: null, points: { $sum: "$delta" } } },
	]).session(session);
	return row?.points ?? 0;
}

/**
 * Put a week whose goal was just met into Overtime, in the transaction that
 * completed it. Counts from the goal, or from `now`: everything earned so far
 * stays before Overtime. False when it does not go into Overtime: it is over,
 * it is from before the rewards by place, or it is in Overtime already.
 */
export async function openOvertime(
	week: OvertimeWeek,
	{ countFrom, name }: { countFrom: "goal" | "now"; name: string },
	now: Date,
	session: Session
): Promise<boolean> {
	if (!week.rewardsByPlace || week.expiresAt <= now) {
		return false;
	}
	const from =
		countFrom === "goal"
			? week.goal
			: week.progress + (await unfoldedPoints(week._id, session));
	const overtime = {
		closedAt: null,
		from,
		reached: 0,
		stages: overtimeStagesOf(week.overtimeStages).map((stage) => ({
			...stage,
		})),
		startedAt: now,
	};
	const claimed = await CommunityChallengeWeekModel.updateOne(
		{ _id: week._id, overtime: null, status: "completed" },
		{ $set: { overtime } },
		{ session }
	);
	if (claimed.modifiedCount === 0) {
		return false;
	}
	await CommunityChallengeContributionModel.updateMany(
		{ weekId: week._id },
		[{ $set: { overtimeBase: "$points" } }],
		{ session, updatePipeline: true }
	);
	await ActivityModel.create(
		[
			{
				createdAt: now,
				payload: { goal: week.goal, name, week: week.week },
				refId: String(week._id),
				refType: "CommunityChallengeWeek",
				type: "challenges.community.overtime",
			},
		],
		{ session }
	);
	await queueInGameBroadcast(
		{
			chat: overtimeStartLine(name, targetsOf({ ...week, overtime })[0]),
			command: ANNOUNCER_COMMAND,
		},
		session
	);
	return true;
}

/** The Discord post for a week that went into Overtime, after the commit. */
export function announceOvertime(week: OvertimeWeek, name: string): void {
	const targets = communityOvertimeTargets(
		week.goal,
		overtimeStagesOf(week.overtimeStages),
		communityMultiplier(week.rewardMultiplier)
	);
	const stages = targets
		.map(
			(t) =>
				`${t.points.toLocaleString("en-US")} points: ${overtimeStageText(t)}`
		)
		.join("\n");
	announce({
		description: `**${name}**\nThe goal is met, but the week is not over: every point from now on counts for Overtime. Everyone who helps in Overtime gets the chests of each stage we reach together.\n${stages}\nEnds <t:${Math.floor(week.expiresAt.getTime() / 1000)}:R>.`,
		title: `Overtime! Community goal: week ${week.week}`,
	});
}

/** Overtime for the running week whose goal was met before there was any. */
export async function startForRunningWeek(now: Date): Promise<boolean> {
	const week = await CommunityChallengeWeekModel.findOne({
		expiresAt: { $gt: now },
		overtime: null,
		rewardsByPlace: true,
		status: "completed",
	})
		.sort({ week: -1 })
		.lean<OvertimeWeek>()
		.exec();
	if (!week) {
		return false;
	}
	const challenge = await CommunityChallengeModel.findById(week.challengeId, {
		name: 1,
		points: 1,
	}).lean();
	const name = weekName(challenge, week.goal);
	const started = await withTransaction(async (session) => {
		// Read again in here: the points it counts from must be these.
		const fresh = await CommunityChallengeWeekModel.findById(week._id)
			.session(session)
			.lean<OvertimeWeek>()
			.exec();
		return (
			fresh !== null &&
			(await openOvertime(fresh, { countFrom: "now", name }, now, session))
		);
	});
	if (started) {
		announceOvertime(week, name);
	}
	return started;
}

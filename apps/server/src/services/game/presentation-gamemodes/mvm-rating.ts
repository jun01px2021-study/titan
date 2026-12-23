// The rating of a finished MvM mission (#1483): stars for the time, a grade for
// the credits the team picked up, and the bonus XP both pay on top of the
// mission's normal XP (`xp:missionCompleted`, which this never touches). The
// numbers are MVM_RATING in @hype/game-contract.
import {
	type mongoose,
	NovusMissionCompletionModel,
	ProfileModel,
} from "@hype/db";
import {
	ECONOMY_XP_BASE,
	MVM_RATING,
	type MvmCreditGrade,
	type MvmStars,
	type MvmStarTimes,
	mvmBonusShare,
	mvmCreditGrade,
	type mvmMissionComplete,
	mvmStars,
} from "@hype/game-contract";
import type { z } from "zod";

import type { EventCtx } from "../core/registry";
import type { ObjectId } from "../core/types";
import { utcDay } from "./common";
import { starPlanOf } from "./mvm-star-times";
import { missionSeconds, type TimeField } from "./mvm-times";

type MissionPayload = z.infer<(typeof mvmMissionComplete)["payload"]>;

const MILLI = 1000;
const DAY_MS = 86_400_000;

/** Runs whose time is not that of the whole mission: they get the one star of any clear. */
const PARTIAL_RUNS: readonly string[] = ["late", "skipped"];

/** The stars of a finished run. */
export const runStars = (
	run: { seconds: number; unranked: string },
	times: MvmStarTimes
): MvmStars =>
	PARTIAL_RUNS.includes(run.unranked) ? 1 : mvmStars(run.seconds, times);

/** The XP a rating pays before boosts, in thousandths. */
export const ratingMilliXp = (
	stars: MvmStars | null,
	grade: MvmCreditGrade | null
) =>
	Math.round(
		ECONOMY_XP_BASE.missionCompleted * MILLI * mvmBonusShare(stars, grade)
	);

export interface Rating {
	grade: MvmCreditGrade | null;
	stars: MvmStars | null;
	/** Null while the mission's star times are not known: no stars then. */
	times: MvmStarTimes | null;
}

export async function rateMission(
	ctx: EventCtx,
	field: TimeField,
	p: MissionPayload
): Promise<Rating> {
	const grade = mvmCreditGrade(p.creditsAcquired ?? 0, p.creditsDropped ?? 0);
	if (p.unranked === undefined) {
		// A plugin from before the ranked rules: nothing says what the time covers.
		return { grade, stars: null, times: null };
	}
	const plan = await starPlanOf(field, p, ctx.session);
	if (!plan) {
		return { grade, stars: null, times: null };
	}
	return {
		grade,
		stars: runStars(
			{ seconds: missionSeconds(p), unranked: p.unranked },
			plan.times
		),
		times: plan.times,
	};
}

/** Whether the player got the last bonus of the UTC day `at` is in. */
export async function dayIsPaid(
	steamId: string,
	at: Date,
	session: mongoose.ClientSession
): Promise<boolean> {
	const from = new Date(utcDay(at));
	const paid = await NovusMissionCompletionModel.countDocuments(
		{
			bonusXp: { $gt: 0 },
			completedAt: { $gte: from, $lt: new Date(from.getTime() + DAY_MS) },
			steamId,
		},
		{ session }
	);
	return paid >= MVM_RATING.paidPerDay;
}

/** False when the player was paid for this run, or got the day's last bonus. */
async function mayBePaid(
	ctx: EventCtx,
	sessionId: ObjectId,
	steamId: string
): Promise<boolean> {
	const inRun = await NovusMissionCompletionModel.exists({
		sessionId,
		steamId,
	}).session(ctx.session);
	return !(inRun || (await dayIsPaid(steamId, ctx.occurredAt, ctx.session)));
}

/**
 * Pays the bonus of a rating and returns the XP each player got. Call it before
 * the run's completion rows are written: a player who has one was paid already,
 * so a run pays once even when its end is sent twice as two events (the same
 * event sent again never gets here). Only ranked runs, only players who were in
 * at least half of the waves, and no XP from dev servers.
 */
export async function payRating(
	ctx: EventCtx,
	input: {
		p: MissionPayload;
		players: readonly string[];
		rating: Rating;
		sessionId: ObjectId;
		/** Won waves of the run each player was in. */
		waves: ReadonlyMap<string, number>;
	}
): Promise<Map<string, number>> {
	const { p, rating, sessionId, waves } = input;
	const paid = new Map<string, number>();
	if (p.unranked !== "" || ctx.server.trust === "dev") {
		return paid;
	}
	const baseMilliXp = ratingMilliXp(rating.stars, rating.grade);
	if (baseMilliXp <= 0) {
		return paid;
	}
	const share = (steamId: string) => (waves.get(steamId) ?? 0) / p.waves;
	for (const steamId of input.players) {
		if (share(steamId) < MVM_RATING.minWaveShare) {
			continue;
		}
		// biome-ignore lint/performance/noAwaitInLoops: grants are ordered inside one transaction
		if (!(await mayBePaid(ctx, sessionId, steamId))) {
			continue;
		}
		const profile = await ProfileModel.findOne(
			{ steamId },
			{ userId: 1 },
			{ session: ctx.session }
		).lean<{ userId?: ObjectId }>();
		if (!profile?.userId) {
			continue; // the run still counts for the others
		}
		const { xp } = await ctx.rewards.grant(
			profile.userId,
			[{ baseMilliXp, kind: "xp", reason: "mvmRating" }],
			{ reason: "mvmRating" }
		);
		if (xp > 0) {
			paid.set(steamId, xp);
		}
	}
	return paid;
}

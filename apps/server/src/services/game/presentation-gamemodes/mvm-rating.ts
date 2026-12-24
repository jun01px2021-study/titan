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
	MVM_SHORT_MISSION,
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
import type { PaidPlayer } from "./mvm-record-rewards";
import { isTooShort } from "./mvm-short-missions";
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

/** The XP a rating pays before boosts, in thousandths; less for a `short` mission (#1993). */
export const ratingMilliXp = (
	stars: MvmStars | null,
	grade: MvmCreditGrade | null,
	short: boolean
) =>
	Math.round(
		ECONOMY_XP_BASE.missionCompleted *
			MILLI *
			mvmBonusShare(stars, grade) *
			(short ? MVM_SHORT_MISSION.xpShare : 1)
	);

export interface Rating {
	grade: MvmCreditGrade | null;
	/** The mission is too short for rewards (./mvm-short-missions). */
	short: boolean;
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
		return { grade, short: false, stars: null, times: null };
	}
	const short = await isTooShort(field, p.load, ctx.session);
	const plan = await starPlanOf(field, p, ctx.session);
	if (!plan) {
		return { grade, short, stars: null, times: null };
	}
	return {
		grade,
		short,
		stars: runStars(
			{ seconds: missionSeconds(p), unranked: p.unranked },
			plan.times
		),
		times: plan.times,
	};
}

/**
 * Whether the player got the last bonus of the UTC day `at` is in. The XP of
 * records (#1980) is inside the same limit.
 */
export async function dayIsPaid(
	steamId: string,
	at: Date,
	session: mongoose.ClientSession
): Promise<boolean> {
	const from = new Date(utcDay(at));
	const paid = await NovusMissionCompletionModel.countDocuments(
		{
			$or: [{ bonusXp: { $gt: 0 } }, { "rewards.xp": { $gt: 0 } }],
			completedAt: { $gte: from, $lt: new Date(from.getTime() + DAY_MS) },
			steamId,
		},
		{ session }
	);
	return paid >= MVM_RATING.paidPerDay;
}

/**
 * The players a finished run can pay: only ranked runs, only players who were
 * in at least half of the waves, and none on dev servers. Call it before the
 * run's completion rows are written: a player who has one was paid already, so a
 * run pays once even when its end is sent twice as two events (the same event
 * sent again never gets here).
 */
export async function paidPlayers(
	ctx: EventCtx,
	input: {
		p: MissionPayload;
		players: readonly string[];
		sessionId: ObjectId;
		/** Won waves of the run each player was in. */
		waves: ReadonlyMap<string, number>;
	}
): Promise<PaidPlayer[]> {
	const { p, sessionId, waves } = input;
	if (p.unranked !== "" || ctx.server.trust === "dev") {
		return [];
	}
	const { session } = ctx;
	const inRun = await NovusMissionCompletionModel.distinct("steamId", {
		sessionId,
	}).session(session);
	const steamIds = input.players.filter(
		(steamId) =>
			(waves.get(steamId) ?? 0) / p.waves >= MVM_RATING.minWaveShare &&
			!inRun.includes(steamId)
	);
	const profiles = await ProfileModel.find(
		{ steamId: { $in: steamIds } },
		{ steamId: 1, userId: 1 },
		{ session }
	).lean<{ steamId: string; userId?: ObjectId }[]>();
	const users = new Map(profiles.map((row) => [row.steamId, row.userId]));
	const out: PaidPlayer[] = [];
	for (const steamId of steamIds) {
		const userId = users.get(steamId);
		if (userId) {
			out.push({
				// biome-ignore lint/performance/noAwaitInLoops: a transaction runs one operation at a time
				dayPaid: await dayIsPaid(steamId, ctx.occurredAt, session),
				rewards: ctx.rewards,
				steamId,
				userId,
			});
		}
	}
	return out;
}

/** Pays the bonus of a rating and returns the XP each player got. */
export async function payRating(
	rating: Rating,
	players: readonly PaidPlayer[]
): Promise<Map<string, number>> {
	const paid = new Map<string, number>();
	const baseMilliXp = ratingMilliXp(rating.stars, rating.grade, rating.short);
	if (baseMilliXp <= 0) {
		return paid;
	}
	for (const { rewards, steamId, userId } of players.filter(
		({ dayPaid }) => !dayPaid
	)) {
		// biome-ignore lint/performance/noAwaitInLoops: grants are ordered inside one transaction
		const { xp } = await rewards.grant(
			userId,
			[{ baseMilliXp, kind: "xp", reason: "mvmRating" }],
			{ reason: "mvmRating" }
		);
		if (xp > 0) {
			paid.set(steamId, xp);
		}
	}
	return paid;
}

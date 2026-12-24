// MvM runs that count again (#1982). Staff call an invalid run valid with
// services/admin/mission-runs.ts; what it missed through the mark is then paid
// by the rules of any ranked run: the stars, the bonus XP and the roll for a
// blueprint. Once: a run that was paid keeps its XP and gets no second.
// Staff can also do it in the game while the run is played (`sm_validrun`).
import {
	type mongoose,
	NovusMissionCompletionModel,
	NovusWaveModel,
	ProfileModel,
} from "@hype/db";
import {
	MVM_RATING,
	type MvmCreditGrade,
	type MvmStars,
	type MvmStarTimes,
} from "@hype/game-contract";

import type { EventCtx } from "../core/registry";
import { siteCtxIn } from "../core/site-ctx";
import { dropMissionBlueprints } from "../economy/blueprint-drops";
import { dayIsPaid, ratingMilliXp, runStars } from "./mvm-rating";

type Id = mongoose.Types.ObjectId;

/** Words in `unranked` that say no more than the mark itself. */
const MARK_WORDS = ["admin", "cheats", "skipped"];

/** Back to what the row would say without the mark: another reason stays. */
export const UNMARK: mongoose.UpdateWithAggregationPipeline = [
	{
		$set: {
			unranked: {
				$ifNull: [
					"$validUnranked",
					{ $cond: [{ $in: ["$unranked", MARK_WORDS] }, "", "$unranked"] },
				],
			},
		},
	},
	{ $unset: ["invalid", "invalidWave", "validUnranked"] },
];

/**
 * The game says the run counts, so its waves from before count too: a run stays
 * invalid to its end unless staff took the mark off in the game. A mark that
 * staff gave on the website stays.
 */
export async function countEarlierWaves(
	ctx: EventCtx,
	sessionId: Id
): Promise<void> {
	await NovusWaveModel.updateMany(
		{
			invalid: { $ne: "staff", $type: "string" },
			playedAt: { $lte: ctx.occurredAt },
			sessionId,
		},
		UNMARK,
		{ session: ctx.session, updatePipeline: true }
	);
}

interface Run {
	_id: Id;
	bonusXp?: number;
	completedAt: Date;
	creditGrade?: MvmCreditGrade;
	stars?: MvmStars;
	starTimes?: number[];
	steamId: string;
	time: number;
	waves?: number;
	wavesPlayed?: number;
}

/**
 * The stars of the run now that it counts. Without star times there are none
 * yet: the hourly job rates it once the mission has them (./mvm-rate-again.ts).
 */
const starsNow = (run: Run): MvmStars | null =>
	run.starTimes?.length === 4
		? (Math.max(
				runStars(
					{ seconds: run.time, unranked: "" },
					run.starTimes as MvmStarTimes
				),
				run.stars ?? 1
			) as MvmStars)
		: (run.stars ?? null);

/** False when the player got the bonus already, or never could. */
async function isOwed(run: Run, session: mongoose.ClientSession) {
	const share =
		(run.wavesPlayed ?? 0) / (run.waves || Number.POSITIVE_INFINITY);
	return (
		run.bonusXp === 0 && // none at all: a dev server's run
		share >= MVM_RATING.minWaveShare &&
		!(await dayIsPaid(run.steamId, run.completedAt, session))
	);
}

/** Pays one player's bonus and gives the roll that comes with it. */
async function payBonus(
	run: Run,
	stars: MvmStars | null,
	session: mongoose.ClientSession
): Promise<void> {
	const baseMilliXp = ratingMilliXp(stars, run.creditGrade ?? null);
	if (baseMilliXp <= 0 || !(await isOwed(run, session))) {
		return;
	}
	const profile = await ProfileModel.findOne(
		{ steamId: run.steamId },
		{ userId: 1 },
		{ session }
	).lean<{ userId?: Id }>();
	const ctx = profile?.userId
		? await siteCtxIn(
				{
					ledgerRef: { id: run._id, type: "NovusMissionCompletion" },
					type: "site.mvm.validAgain",
					userId: profile.userId,
				},
				session
			)
		: null;
	if (!(ctx && profile?.userId)) {
		return; // the run still counts for the others
	}
	const { xp } = await ctx.rewards.grant(
		profile.userId,
		[{ baseMilliXp, kind: "xp", reason: "mvmRating" }],
		{ reason: "mvmRating" }
	);
	await NovusMissionCompletionModel.updateOne(
		{ _id: run._id },
		{ $set: { bonusXp: xp } },
		{ session }
	);
	await dropMissionBlueprints(ctx, [run.steamId]);
}

/** Gives the players of a run what it missed while it was invalid. */
export async function payMissed(
	sessionId: Id,
	session: mongoose.ClientSession
): Promise<void> {
	// A run that is unranked for another reason pays nothing.
	const runs = await NovusMissionCompletionModel.find(
		{ sessionId, unranked: "" },
		null,
		{ session }
	).lean<Run[]>();
	for (const run of runs) {
		const stars = starsNow(run);
		if (stars !== null && stars !== run.stars) {
			// biome-ignore lint/performance/noAwaitInLoops: a transaction runs one operation at a time
			await NovusMissionCompletionModel.updateOne(
				{ _id: run._id },
				{ $set: { stars } },
				{ session }
			);
		}
		await payBonus(run, stars, session);
	}
}

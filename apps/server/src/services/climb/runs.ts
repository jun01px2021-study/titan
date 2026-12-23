// The Climb: runs from `start` to `finish`, and the bests they raise.
//
// `start` issues a run on a tower the server picks (the day's own seed on a
// daily run, a fresh random one on a free climb). `finish` takes the steps
// the climber pressed and when, replays them through the shared engine
// (`@hype/contracts/climb-replay`) and stores only what the replay says. The
// client's own floor count is never read. A run closes once: the update on
// `status: "open"` is the exactly-once guard, so a replayed finish is a 409.
import type {
	ClimbClass,
	ClimbFinishInput,
	ClimbFinishResult,
	ClimbRunView,
	ClimbStartInput,
} from "@hype/contracts/climb";
import {
	acceptDailyDay,
	CLIMB_LIMITS,
	type ReplayResult,
	replayClimb,
	runSeed,
} from "@hype/contracts/climb-replay";
import { ClimbBestModel, ClimbRunModel, mongoose } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";
import type { ClientSession } from "mongoose";

import { grantArcadePlay } from "../arcade/play-reward";
import { shareClimbBest } from "../social/moment-events-more";
import {
	dayClosed,
	replayRejected,
	runExpired,
	runFinished,
	runNotFound,
	runNotYours,
} from "./errors";

/** The all-time board's `day` (daily towers count from 1). */
export const ALL_TIME = 0;

const { ObjectId } = mongoose.Types;

/** A uniformly random 32-bit tower seed from the platform's CSPRNG. */
function freshSeed(): number {
	return crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
}

export async function startRun(
	userId: string,
	input: ClimbStartInput,
	now: Date = new Date()
): Promise<ClimbRunView> {
	let day: number | null = null;
	if (input.mode === "daily") {
		day = acceptDailyDay(input.day, now);
		if (day === null) {
			throw dayClosed(input.day);
		}
	}
	const run = await ClimbRunModel.create({
		day,
		mode: input.mode,
		seed: runSeed(day, freshSeed()),
		startedAt: now,
		userId: new ObjectId(userId),
	});
	return {
		day,
		id: run._id.toHexString(),
		mode: input.mode,
		seed: run.seed,
		startedAt: run.startedAt.toISOString(),
	};
}

type Counted = Extract<ReplayResult, { ok: true }>;
type Verdict = Counted | { ok: false; reason: string };

/**
 * Why the steps cannot stand, or what they climbed: an expired run, a climb
 * longer than the wall time since `start`, or a replay refusal.
 */
function judge(
	run: { seed: number; startedAt: Date },
	steps: ClimbFinishInput["steps"],
	now: Date
): Verdict {
	const wallMs = now.getTime() - run.startedAt.getTime();
	if (wallMs > CLIMB_LIMITS.runTtlMs) {
		return { ok: false, reason: "expired" };
	}
	const lastAt = steps.at(-1)?.at ?? 0;
	if (lastAt > wallMs + CLIMB_LIMITS.lateStartMs) {
		return { ok: false, reason: "too-long" };
	}
	return replayClimb(run.seed, steps);
}

/**
 * Raises the player's best on one board when `floor` beats it (a tie keeps
 * the earlier run). True when the stored best changed. Two runs that finish
 * at once write the same row, so one transaction runs again and sees the
 * other's floor.
 */
async function raiseBest(
	userId: mongoose.Types.ObjectId,
	day: number,
	best: {
		cls: ClimbClass;
		coins: number;
		floor: number;
		reachedAt: Date;
		runId: unknown;
	},
	session: ClientSession
): Promise<boolean> {
	if (best.floor < 1) {
		return false;
	}
	const held = await ClimbBestModel.findOne({ day, userId })
		.select({ floor: 1 })
		.session(session)
		.lean<{ floor: number }>();
	if (held && held.floor >= best.floor) {
		return false;
	}
	await ClimbBestModel.updateOne(
		{ day, userId },
		{ $set: best },
		{ session, upsert: true }
	);
	return true;
}

const refusal = (reason: string) =>
	reason === "expired" ? runExpired() : replayRejected(reason);

async function bestOn(userId: mongoose.Types.ObjectId, day: number) {
	const row = await ClimbBestModel.findOne({ day, userId })
		.select({ cls: 1, floor: 1 })
		.lean<{ cls: ClimbClass; floor: number }>();
	return row ? { cls: row.cls, floor: row.floor } : null;
}

export async function finishRun(
	userId: string,
	runId: string,
	input: ClimbFinishInput,
	now: Date = new Date()
): Promise<ClimbFinishResult> {
	if (!mongoose.isValidObjectId(runId)) {
		throw runNotFound();
	}
	const run = await ClimbRunModel.findById(runId).lean();
	if (!run) {
		throw runNotFound();
	}
	if (run.userId.toHexString() !== userId) {
		throw runNotYours();
	}
	if (run.status === "rejected") {
		// Asked again after a lost answer: the same refusal, never "counted".
		throw refusal(run.rejectedFor ?? "rejected");
	}
	if (run.status !== "open") {
		throw runFinished();
	}
	const verdict = judge(run, input.steps, now);
	if ("reason" in verdict) {
		const closed = await ClimbRunModel.updateOne(
			{ _id: run._id, status: "open" },
			{
				$set: {
					cls: input.cls,
					finishedAt: now,
					rejectedFor: verdict.reason,
					status: "rejected",
				},
			}
		);
		if (closed.modifiedCount === 0) {
			throw runFinished();
		}
		throw refusal(verdict.reason);
	}
	const best = {
		cls: input.cls,
		coins: verdict.coins,
		floor: verdict.floor,
		reachedAt: now,
		runId: run._id,
	};
	// A free run has no day, so it counts on the all-time board only.
	const day = run.day ?? null;
	// The close, the run's XP and its bests commit together: a run pays once,
	// and one that paid is always on the leaderboard.
	const { newBest, play } = await withTransaction(async (session) => {
		const closed = await ClimbRunModel.updateOne(
			{ _id: run._id, status: "open" },
			{
				$set: {
					cls: input.cls,
					coins: verdict.coins,
					finishedAt: now,
					floor: verdict.floor,
					status: "done",
				},
			},
			{ session }
		);
		if (closed.modifiedCount === 0) {
			throw runFinished();
		}
		const allTimeRaised = await raiseBest(run.userId, ALL_TIME, best, session);
		if (allTimeRaised) {
			await shareClimbBest(run.userId, verdict.floor, { now, session });
		}
		const dayRaised =
			day !== null && (await raiseBest(run.userId, day, best, session));
		const paid =
			verdict.floor > 0
				? await grantArcadePlay(
						run.userId,
						{
							action: "floor",
							game: "climb",
							ref: { id: run._id, type: "ClimbRun" },
							units: verdict.floor,
						},
						{ now, session }
					)
				: null;
		return { newBest: allTimeRaised || dayRaised, play: paid };
	});
	const [allTime, daily] = await Promise.all([
		bestOn(run.userId, ALL_TIME),
		day === null ? null : bestOn(run.userId, day),
	]);
	return {
		allTime,
		coins: verdict.coins,
		daily,
		death: verdict.death,
		floor: verdict.floor,
		newBest,
		play,
	};
}

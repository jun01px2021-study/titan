// Who works on a bulk job. A worker claims it with a token of its own for a
// short time and every write of a step asks for that token, so two workers
// can never move one job on. Each step makes the claim last longer; a worker
// that died lets go of the job when the time runs out.
import { randomUUID } from "node:crypto";
import { BulkJobModel, ProfileModel } from "@hype/db";

import type { Owner } from "../inventory/items";
import type { BulkJobRow, ObjectId, Session } from "./types";

/** How long a claim lasts without a step. */
export const LOCK_MS = 30_000;
/** Wait after the first failed group; it doubles with every further one. */
const RETRY_MS = 2000;
const RETRY_MAX_MS = 60_000;

/** The job is no longer this worker's: another one has it, or it ended. */
export class LostClaim extends Error {
	constructor() {
		super("The bulk job is held by another worker or has ended.");
		this.name = "LostClaim";
	}
}

/** A claim of the caller's own, for a job it is about to create. */
export const newClaim = () => ({
	lockedUntil: new Date(Date.now() + LOCK_MS),
	lockToken: randomUUID(),
});

/** The filter of every write of a worker: only while it holds the job. */
export const heldBy = ({ _id, lockToken }: BulkJobRow) => ({
	_id,
	lockToken,
	status: "running" as const,
});

const due = (now: Date) => ({
	lockedUntil: { $lte: now },
	nextAt: { $lte: now },
	status: "running" as const,
});

/** Claims the job that has waited longest, except the ones in `busy`. */
export async function claimJob(
	busy: readonly ObjectId[] = []
): Promise<BulkJobRow | null> {
	return await BulkJobModel.findOneAndUpdate(
		{ ...due(new Date()), _id: { $nin: [...busy] } },
		{ $set: newClaim() },
		{ returnDocument: "after", sort: { nextAt: 1 } }
	).lean<BulkJobRow>();
}

/** Whether another job could be worked on right now. */
export async function othersWait(job: BulkJobRow): Promise<boolean> {
	const other = await BulkJobModel.exists({
		...due(new Date()),
		_id: { $ne: job._id },
	});
	return other !== null;
}

/** The job as it is now, or LostClaim. */
export async function loadHeld(
	claim: BulkJobRow,
	session?: Session
): Promise<BulkJobRow> {
	const job = await BulkJobModel.findOne(heldBy(claim), null, {
		session,
	}).lean<BulkJobRow>();
	if (!job) {
		throw new LostClaim();
	}
	return job;
}

/** Writes to the held job and makes the claim last longer, or LostClaim. */
export async function saveStep(
	claim: BulkJobRow,
	update: {
		$inc?: Record<string, number>;
		$push?: Record<string, unknown>;
		$set?: Record<string, unknown>;
	},
	session?: Session
): Promise<void> {
	const { matchedCount } = await BulkJobModel.updateOne(
		heldBy(claim),
		{
			...update,
			$set: { lockedUntil: new Date(Date.now() + LOCK_MS), ...update.$set },
		},
		{ session }
	);
	if (matchedCount === 0) {
		throw new LostClaim();
	}
}

/** What letting go of a job writes. */
export const released = () => ({ lockedUntil: new Date(0), lockToken: null });

/** Lets go of a job that goes on later, behind the ones already waiting. */
export async function release(claim: BulkJobRow): Promise<void> {
	await BulkJobModel.updateOne(heldBy(claim), {
		$set: { ...released(), nextAt: new Date() },
	});
}

/** Lets go of a job whose group failed; it is tried again after a wait. */
export async function backOff(claim: BulkJobRow): Promise<void> {
	const job = await loadHeld(claim);
	// A stopped job has nothing left to try, only to end.
	const wait = job.stopping
		? RETRY_MS
		: Math.min(RETRY_MAX_MS, RETRY_MS * 2 ** Math.min(job.tries, 10));
	await BulkJobModel.updateOne(heldBy(claim), {
		$inc: { tries: 1 },
		$set: { ...released(), nextAt: new Date(Date.now() + wait) },
	});
}

/** The player as an inventory owner; null without a game profile. */
export async function ownerOfJob(userId: ObjectId): Promise<Owner | null> {
	const profile = await ProfileModel.findOne({ userId }, { steamId: 1 }).lean<{
		steamId?: string;
	}>();
	return profile?.steamId ? { steamId: profile.steamId, userId } : null;
}

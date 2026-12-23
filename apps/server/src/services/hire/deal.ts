// Asking for a job and answering (#1758). One player picks an offer and the
// time, the other one says yes within two minutes. The yes takes the whole
// price from the hirer; without the gems there is no job.
import {
	HIRE_LIMITS,
	type HireAskInput,
	hireTotal,
	hireWaitSeconds,
} from "@hype/contracts/hire";
import { HireJobModel, HireOfferModel } from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { withTransaction } from "@hype/db/lib/tx";

import { hireError, jobNotFound, offerNotFound } from "./errors";
import { assertMayDeal, assertMayHire } from "./gates";
import { gemsText, holdGems } from "./money";
import { notifyHire } from "./notify";
import { playersOnIdle } from "./place";
import { hireFeePercent } from "./settings";
import {
	type HireCtx,
	type Id,
	type JobRow,
	type Me,
	type OfferRow,
	playerOf,
	type Session,
	secondsAfter,
} from "./types";

interface Seen {
	/** Both play from one internet connection (the game server compares). */
	sameAddress?: boolean;
}

const busy = (cause?: unknown) =>
	hireError("busy", "One of you already has a job. Finish it first.", {
		cause,
	});

/** Close questions nobody answers any more. No gems were taken for them. */
const dropAsks = (
	filter: Record<string, unknown>,
	now: Date,
	session: Session
) =>
	HireJobModel.updateMany(
		{ ...filter, status: "asked" },
		{ $set: { endedAt: now, status: "expired" } },
		{ session }
	);

/** The price, fee and time are still what the player saw. */
async function assertSameTerms(
	offer: OfferRow,
	input: HireAskInput,
	session: Session
): Promise<void> {
	const fee = await hireFeePercent(session);
	if (
		offer.pricePerMinute !== input.pricePerMinute ||
		fee !== input.feePercent
	) {
		throw hireError(
			"offerChanged",
			"The price or the fee changed. Look at the offer again.",
			{ details: { feePercent: fee, pricePerMinute: offer.pricePerMinute } }
		);
	}
	if (input.minutes < offer.minMinutes || input.minutes > offer.maxMinutes) {
		throw hireError(
			"invalid",
			`Pick ${offer.minMinutes} to ${offer.maxMinutes} minutes.`
		);
	}
}

/** Neither has a job and the hirer can pay (the yes checks both again). */
async function assertFreeAndFunded(
	hirer: Me,
	target: Me,
	total: number,
	session: Session
): Promise<void> {
	const taken = await HireJobModel.exists({
		busyIds: { $in: [hirer.userId, target.userId] },
		open: true,
	}).session(session);
	if (taken) {
		throw busy();
	}
	if (hirer.gems < total) {
		throw hireError(
			"insufficientFunds",
			`This job costs ${gemsText(total)} and the hirer does not have enough.`
		);
	}
}

async function insertAsk(
	row: Record<string, unknown>,
	session: Session
): Promise<JobRow> {
	try {
		const [doc] = await HireJobModel.create([row], { session });
		return doc?.toObject() as unknown as JobRow;
	} catch (error) {
		if (isDuplicateKeyError(error)) {
			throw hireError(
				"busy",
				"You already asked someone. Wait for the answer or take it back.",
				{ cause: error }
			);
		}
		throw error;
	}
}

/** Take an offer: its owner gets two minutes to answer. */
export async function askForJob(
	userId: Id | string,
	input: HireAskInput,
	ctx: HireCtx & Seen
): Promise<JobRow> {
	return await withTransaction(
		async (session) => {
			const offer = await HireOfferModel.findOne({
				_id: input.offerId,
				active: true,
			})
				.session(session)
				.lean<OfferRow | null>();
			if (!offer) {
				throw offerNotFound();
			}
			const me = await playerOf(userId, session);
			await assertMayDeal(me.userId, offer.userId, ctx.now, ctx.sameAddress);
			await assertSameTerms(offer, input, session);

			const owner = await playerOf(offer.userId, session);
			const mine = offer.kind === "hirer" ? "target" : "hirer";
			await assertMayHire(me.userId, mine, ctx.now, { self: true, session });
			await assertMayHire(owner.userId, offer.kind, ctx.now, {
				self: false,
				session,
			});
			const here = await playersOnIdle([owner.steamId]);
			const serverId = here.get(owner.steamId);
			if (!serverId) {
				throw hireError(
					"notHere",
					"This player is not on the Idle server right now."
				);
			}
			const [hirer, target] = mine === "hirer" ? [me, owner] : [owner, me];
			const total = hireTotal(input.minutes, input.pricePerMinute);
			await assertFreeAndFunded(hirer, target, total, session);
			// An old question of mine that ran out does not block this one.
			await dropAsks(
				{ answerBy: { $lte: ctx.now }, askerId: me.userId },
				ctx.now,
				session
			);
			const job = await insertAsk(
				{
					answerBy: secondsAfter(ctx.now, HIRE_LIMITS.answerSeconds),
					askerId: me.userId,
					feePercent: input.feePercent,
					hirerId: hirer.userId,
					hirerSteamId: hirer.steamId,
					minutes: input.minutes,
					offerId: offer._id,
					pricePerMinute: input.pricePerMinute,
					serverId,
					targetId: target.userId,
					targetSteamId: target.steamId,
				},
				session
			);
			await notifyHire(
				job._id,
				{ other: me.userId, recipient: owner.userId },
				{ as: offer.kind, kind: "asked", minutes: input.minutes, total },
				session
			);
			return job;
		},
		{ session: ctx.session }
	);
}

/** The question I may answer. */
async function askToMe(
	jobId: Id | string,
	userId: Id | string,
	now: Date,
	session: Session
): Promise<JobRow> {
	const job = await HireJobModel.findOne({
		_id: jobId,
		$or: [{ hirerId: userId }, { targetId: userId }],
		askerId: { $ne: userId },
	})
		.session(session)
		.lean<JobRow | null>();
	if (!job) {
		throw jobNotFound();
	}
	if (job.status !== "asked") {
		throw hireError("wrongState", "This was already answered.");
	}
	if (job.answerBy <= now) {
		throw hireError("wrongState", "The two minutes to answer are over.");
	}
	return job;
}

/** asked -> waiting, with both players marked busy. */
async function openJob(
	job: JobRow,
	now: Date,
	session: Session
): Promise<JobRow> {
	try {
		const opened = await HireJobModel.findOneAndUpdate(
			{ _id: job._id, status: "asked" },
			{
				$set: {
					acceptedAt: now,
					busyIds: [job.hirerId, job.targetId],
					heldGems: hireTotal(job.minutes, job.pricePerMinute),
					open: true,
					status: "waiting",
					waitUntil: secondsAfter(now, hireWaitSeconds("start")),
					waitWhy: "start",
				},
			},
			{ returnDocument: "after", session }
		).lean<JobRow | null>();
		if (!opened) {
			throw hireError("wrongState", "This was already answered.");
		}
		return opened;
	} catch (error) {
		throw isDuplicateKeyError(error) ? busy(error) : error;
	}
}

/** Say yes (the gems are taken and held) or no. */
export async function answerJob(
	userId: Id | string,
	jobId: Id | string,
	accept: boolean,
	ctx: HireCtx & Seen
): Promise<JobRow> {
	return await withTransaction(
		async (session) => {
			const job = await askToMe(jobId, userId, ctx.now, session);
			const people = { other: userId as Id, recipient: job.askerId };
			if (!accept) {
				const declined = await HireJobModel.findOneAndUpdate(
					{ _id: job._id, status: "asked" },
					{ $set: { endedAt: ctx.now, status: "declined" } },
					{ returnDocument: "after", session }
				).lean<JobRow | null>();
				if (!declined) {
					throw hireError("wrongState", "This was already answered.");
				}
				await notifyHire(job._id, people, { kind: "declined" }, session);
				return declined;
			}
			await assertMayDeal(job.hirerId, job.targetId, ctx.now, ctx.sameAddress);
			for (const kind of ["hirer", "target"] as const) {
				const side = kind === "hirer" ? job.hirerId : job.targetId;
				// biome-ignore lint/performance/noAwaitInLoops: two reads of one transaction
				await assertMayHire(side, kind, ctx.now, {
					self: side.equals(userId),
					session,
				});
			}
			const opened = await openJob(job, ctx.now, session);
			const left = await holdGems(opened, opened.heldGems, session);
			ctx.gems?.(opened.hirerSteamId, left);
			// Both are busy now: every other question of theirs is off the table.
			const both = [job.hirerId, job.targetId];
			await dropAsks(
				{ $or: [{ hirerId: { $in: both } }, { targetId: { $in: both } }] },
				ctx.now,
				session
			);
			await notifyHire(job._id, people, { kind: "accepted" }, session);
			return opened;
		},
		{ session: ctx.session }
	);
}

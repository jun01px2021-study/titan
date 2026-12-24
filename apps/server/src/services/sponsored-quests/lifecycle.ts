// The sponsored quest job (every 5 minutes). Each step is a guarded change in
// a transaction of its own, so a repeated run changes nothing twice:
// 1. waiting for review for 72 hours: closed, everything goes back;
// 2. live past its last day: ended, players who have it can still finish it;
// 3. copies past their time limit are closed, so their place is free again;
// 4. closed quests: credits nobody can earn any more go back, and the sponsor
//    is told once nothing is held.
import { SPONSORED_QUEST_LIMITS as L } from "@hype/contracts/sponsored-quests";
import { type mongoose, PlayerQuestModel, SponsoredQuestModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { logEvent } from "../../lib/request-log";
import { QUEST_STATUS } from "../game/quests-law/quest-rows";
import { refundFree } from "./money";
import { notifySponsoredQuest } from "./notify";
import { closeQuest } from "./state";

type Id = mongoose.Types.ObjectId;

const HOUR_MS = 3_600_000;
const BATCH = 200;
/** A game server may send the last progress a little late. */
const LATE_MS = 15 * 60_000;

export interface SponsoredLifecycleResult {
	ended: number;
	failed: number;
	settled: number;
	timedOut: number;
}

/**
 * Runs `step` for each quest, and counts those it changed. One that fails
 * (the sponsor's account is gone, for example) does not stop the others.
 */
async function each(
	filter: Record<string, unknown>,
	step: (id: Id) => Promise<boolean>
): Promise<{ done: number; failed: number }> {
	const rows = await SponsoredQuestModel.find(filter, { _id: 1 })
		.sort({ _id: 1 })
		.limit(BATCH)
		.lean();
	let done = 0;
	let failed = 0;
	for (const { _id } of rows) {
		try {
			// biome-ignore lint/performance/noAwaitInLoops: one transaction per quest
			done += (await step(_id)) ? 1 : 0;
		} catch (error) {
			failed += 1;
			logEvent(
				"error",
				{
					action: "sponsored_quests.lifecycle",
					sponsoredQuestId: String(_id),
				},
				error
			);
		}
	}
	return { done, failed };
}

const timeOut = (id: Id, now: Date): Promise<boolean> =>
	withTransaction(async (session) => {
		const quest = await closeQuest(id, ["pending"], "rejected", now, session, {
			reason: `Not reviewed within ${L.reviewTimeoutHours} hours`,
		});
		if (!quest) {
			return false;
		}
		const { cents } = await refundFree(id, now, session);
		await notifySponsoredQuest(
			quest.userId,
			quest,
			{ kind: "timedOut", refundCents: cents },
			session
		);
		return true;
	});

const end = (id: Id, now: Date): Promise<boolean> =>
	withTransaction(
		async (session) =>
			(await closeQuest(id, ["live"], "ended", now, session)) !== null
	);

/** Close the copies whose time ran out, of every quest that holds credits. */
async function closeOverCopies(now: Date): Promise<void> {
	const questIds = await SponsoredQuestModel.distinct("questId", {
		questId: { $ne: null },
		settledAt: null,
	});
	if (questIds.length > 0) {
		await PlayerQuestModel.updateMany(
			{
				expiresAt: { $lt: new Date(now.getTime() - LATE_MS) },
				questId: { $in: questIds },
				status: QUEST_STATUS.active,
			},
			{ $set: { status: QUEST_STATUS.expired } }
		);
	}
}

const settle = (id: Id, now: Date): Promise<boolean> =>
	withTransaction(async (session) => {
		const { settled } = await refundFree(id, now, session);
		if (!settled) {
			return false;
		}
		const quest = await SponsoredQuestModel.findById(id, null, {
			session,
		}).lean();
		if (quest) {
			await notifySponsoredQuest(
				quest.userId,
				quest,
				{
					kind: "ended",
					paid: quest.completions,
					refundCents: quest.refundedCents,
				},
				session
			);
		}
		return true;
	});

export async function runSponsoredLifecycle(
	now = new Date()
): Promise<SponsoredLifecycleResult> {
	const waitingSince = new Date(now.getTime() - L.reviewTimeoutHours * HOUR_MS);
	const timedOut = await each(
		{ createdAt: { $lte: waitingSince }, status: "pending" },
		(id) => timeOut(id, now)
	);
	const ended = await each({ endsAt: { $lte: now }, status: "live" }, (id) =>
		end(id, now)
	);
	await closeOverCopies(now);
	const settled = await each(
		{ settledAt: null, status: { $nin: ["pending", "live"] } },
		(id) => settle(id, now)
	);
	return {
		ended: ended.done,
		failed: timedOut.failed + ended.failed + settled.failed,
		settled: settled.done,
		timedOut: timedOut.done,
	};
}

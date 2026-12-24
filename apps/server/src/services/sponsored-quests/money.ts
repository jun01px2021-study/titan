// Every credit movement of sponsored quests, with its ledger reason. Each runs
// inside the caller's transaction:
//   sponsored_quest.fund    sponsor -> held, when it is sent
//   sponsored_quest.payout  held -> player, when they finish it
//   sponsored_quest.refund  held -> sponsor, what nobody can earn any more
// No credits are made here. pool = paid + refunded + held at every moment.
import {
	type mongoose,
	PlayerQuestModel,
	type SponsoredQuest,
	SponsoredQuestModel,
} from "@hype/db";
import { applyDeltas, InsufficientFunds } from "@hype/db/lib/wallet";

import { QUEST_STATUS } from "../game/quests-law/quest-rows";
import { usd } from "../player-contracts/money";
import { SPONSORED_QUEST_ERRORS as E, SponsoredQuestError } from "./errors";

type Id = mongoose.Types.ObjectId;
type Session = mongoose.ClientSession;

export type SponsoredQuestDoc = SponsoredQuest & {
	_id: Id;
	createdAt: Date;
};

export const LEDGER_REASONS = {
	fund: "sponsored_quest.fund",
	payout: "sponsored_quest.payout",
	refund: "sponsored_quest.refund",
} as const;

const ref = (id: Id) => ({ id, type: "SponsoredQuest" });

/** Take the whole pool from the sponsor. Returns their balance after it. */
export async function fundQuest(
	sponsorId: Id,
	id: Id,
	cents: number,
	session: Session
): Promise<number> {
	try {
		const after = await applyDeltas(
			sponsorId,
			{ credits: -cents },
			{ reason: LEDGER_REASONS.fund, ref: ref(id), session }
		);
		return after.credits;
	} catch (error) {
		if (error instanceof InsufficientFunds) {
			// biome-ignore lint/style/useErrorCause: the cause goes in DomainError's options argument
			throw new SponsoredQuestError(
				E.insufficientFunds.status,
				E.insufficientFunds.code,
				`This quest costs ${usd(cents)} and you do not have enough credits.`,
				undefined,
				{ cause: error }
			);
		}
		throw error;
	}
}

/**
 * Pay one player from the held credits. Returns their balance and the quest
 * after it, or null when it holds too little.
 */
export async function payFromHeld(
	id: Id,
	playerId: Id,
	cents: number,
	session: Session
): Promise<{ credits: number; quest: SponsoredQuestDoc } | null> {
	const quest = await SponsoredQuestModel.findOneAndUpdate(
		{ _id: id, escrowCents: { $gte: cents }, settledAt: null },
		{
			$inc: { completions: 1, escrowCents: -cents, paidCents: cents, rev: 1 },
		},
		{ returnDocument: "after", session }
	).lean<SponsoredQuestDoc>();
	if (!quest) {
		return null;
	}
	const after = await applyDeltas(
		playerId,
		{ credits: cents },
		{ reason: LEDGER_REASONS.payout, ref: ref(id), session }
	);
	return { credits: after.credits, quest };
}

/** Players who have a sponsored quest now, by the id of its daily contract. */
export async function heldPlaces(
	questIds: readonly Id[],
	session?: Session
): Promise<Map<string, number>> {
	if (questIds.length === 0) {
		return new Map();
	}
	const rows = await PlayerQuestModel.aggregate<{ _id: Id; n: number }>([
		{
			$match: { questId: { $in: questIds }, status: QUEST_STATUS.active },
		},
		{ $group: { _id: "$questId", n: { $sum: 1 } } },
	]).session(session ?? null);
	return new Map(rows.map((row) => [String(row._id), row.n]));
}

/** What a refund did. `settled`: nothing is held any more. */
export interface Refunded {
	cents: number;
	settled: boolean;
}

/**
 * Give the sponsor of a closed quest the credits nobody can earn any more: all
 * that is held, less the reward of every player who still has it. Safe to run
 * again: a second run finds nothing free. The write comes first, so a payout
 * or a second refund at the same moment conflicts and runs after this one.
 */
export async function refundFree(
	id: Id,
	now: Date,
	session: Session
): Promise<Refunded> {
	const quest = await SponsoredQuestModel.findOneAndUpdate(
		{ _id: id, settledAt: null, status: { $nin: ["pending", "live"] } },
		{ $inc: { rev: 1 } },
		{ returnDocument: "after", session }
	).lean<SponsoredQuestDoc>();
	if (!quest) {
		return { cents: 0, settled: false };
	}
	const held = quest.questId
		? ((await heldPlaces([quest.questId], session)).get(
				String(quest.questId)
			) ?? 0)
		: 0;
	const cents = Math.max(0, quest.escrowCents - held * quest.rewardCents);
	const settled = cents === quest.escrowCents;
	if (cents > 0 || settled) {
		await SponsoredQuestModel.updateOne(
			{ _id: id },
			{
				$inc: { escrowCents: -cents, refundedCents: cents },
				...(settled && { $set: { settledAt: now } }),
			},
			{ session }
		);
	}
	if (cents > 0) {
		await applyDeltas(
			quest.userId,
			{ credits: cents },
			{ reason: LEDGER_REASONS.refund, ref: ref(id), session }
		);
	}
	return { cents, settled };
}

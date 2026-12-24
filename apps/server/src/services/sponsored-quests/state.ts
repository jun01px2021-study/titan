// The state of a sponsored quest and of the daily contract players get. Every
// change is a guarded flip in the caller's transaction, so two at once (or a
// retry) change it one time.
import type { DailyTask } from "@hype/contracts/daily-contracts";
import {
	SPONSORED_QUEST_LIMITS as L,
	type SponsoredQuestStatus,
} from "@hype/contracts/sponsored-quests";
import {
	GameQuestDefModel,
	mongoose,
	QuestModel,
	SponsoredQuestModel,
} from "@hype/db";

import type { StaffActor } from "../admin/logs";
import { type BuiltQuest, buildQuest } from "../progression/quest-build";
import { closeDailyContract } from "./daily-row";
import type { SponsoredQuestDoc } from "./money";
import { sponsorOf } from "./sponsors";

type Id = mongoose.Types.ObjectId;
type Session = mongoose.ClientSession;

const DAY_MS = 86_400_000;

/**
 * The daily contract of a sponsored quest, built and checked by the same code
 * as the staff editor. It pays no XP, gems or battle pass XP: only the
 * sponsor's credits.
 */
export const buildSponsored = (
	quest: { description: string; goal: number; task: DailyTask },
	endsAt: Date | null
): Promise<BuiltQuest> =>
	buildQuest(
		{
			description: quest.description,
			enabled: true,
			endsAt,
			frequency: "normal",
			goal: quest.goal,
			hard: false,
			pay: { battlepassXp: 0, gems: 0, xp: 0 },
			plusOnly: false,
			rarity: null,
			scope: "player",
			startsAt: null,
			task: quest.task,
			timeLimitHours: L.holdHours,
		},
		null
	);

export interface Review {
	/** Unset: the system did it. */
	actor?: StaffActor;
	reason: string;
}

const reviewSet = ({ actor, reason }: Review, now: Date) => ({
	"review.reason": reason,
	"review.reviewedAt": now,
	"review.reviewerName": actor?.name ?? "System",
	...(actor && {
		"review.reviewerId": new mongoose.Types.ObjectId(String(actor.id)),
	}),
});

/** pending -> live, with its daily contract. False: it is not waiting any more. */
export async function goLive(
	quest: SponsoredQuestDoc,
	built: BuiltQuest,
	review: Review,
	now: Date,
	session: Session
): Promise<boolean> {
	const questId = new mongoose.Types.ObjectId();
	const endsAt = new Date(now.getTime() + quest.durationDays * DAY_MS);
	const live = await SponsoredQuestModel.updateOne(
		{ _id: quest._id, status: "pending" },
		{
			$inc: { rev: 1 },
			$set: {
				...reviewSet(review, now),
				endsAt,
				publishedAt: now,
				questId,
				status: "live",
			},
		},
		{ session }
	);
	if (live.modifiedCount !== 1) {
		return false;
	}
	await QuestModel.create(
		[
			{
				...built.quest,
				_id: questId,
				editedAt: now,
				endsAt,
				sponsor: { ...sponsorOf(quest), sponsoredId: quest._id },
			},
		],
		{ session }
	);
	await GameQuestDefModel.updateOne(
		{ questId },
		{ $set: { ...built.def, retired: false } },
		{ session, upsert: true }
	);
	return true;
}

/** Close it when it is in one of `from`. Null: it is not. */
export async function closeQuest(
	id: Id,
	from: readonly SponsoredQuestStatus[],
	to: SponsoredQuestStatus,
	now: Date,
	session: Session,
	review?: Review
): Promise<SponsoredQuestDoc | null> {
	const quest = await SponsoredQuestModel.findOneAndUpdate(
		{ _id: id, settledAt: null, status: { $in: [...from] } },
		{
			$inc: { rev: 1 },
			$set: {
				...(review && reviewSet(review, now)),
				closedAt: now,
				status: to,
			},
		},
		{ returnDocument: "after", session }
	).lean<SponsoredQuestDoc>();
	if (quest) {
		await closeDailyContract(quest.questId, now, session);
	}
	return quest;
}

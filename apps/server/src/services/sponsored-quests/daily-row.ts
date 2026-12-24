// The daily contract behind a sponsored quest, when it stops: no new copies,
// and, on a take down, none left with players. A file of its own, so the game
// can use it without the code that builds one.
import {
	GameQuestDefModel,
	type mongoose,
	PlayerQuestModel,
	QuestModel,
} from "@hype/db";

import { QUEST_STATUS } from "../game/quests-law/quest-rows";

type Id = mongoose.Types.ObjectId;
type Session = mongoose.ClientSession;

/** Stop giving out the daily contract. Players who have it keep it. */
export async function closeDailyContract(
	questId: Id | null | undefined,
	now: Date,
	session: Session
): Promise<void> {
	if (questId) {
		await QuestModel.updateOne(
			{ _id: questId },
			{ $set: { enabled: false, removedAt: now } },
			{ session }
		);
	}
}

/** Take it away from the players who have it (take down). */
export async function retireCopies(
	questId: Id,
	session: Session
): Promise<void> {
	await PlayerQuestModel.updateMany(
		{ questId, status: QUEST_STATUS.active },
		{ $set: { status: QUEST_STATUS.retired } },
		{ session }
	);
	await GameQuestDefModel.updateOne(
		{ questId },
		{ $set: { retired: true } },
		{ session }
	);
}

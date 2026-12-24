// Time limits of daily contracts (#349). A definition may have one
// (`Quest.timeLimitHours`); the clock starts when a player gets the contract,
// and the end is written on their copy (`PlayerQuest.expiresAt`), so a limit
// staff change later is for new copies only. Without it nothing ever expires.
//
// Every read leaves out what is over, so it is gone at once, also for players
// who are not online. The drop check closes the row (status `expired`) before
// it counts the slots, so the slot is free for that same check.
import { PlayerQuestModel } from "@hype/db";

import type { EventCtx } from "../core/registry";
import { type ActiveQuest, QUEST_STATUS, type QuestOwner } from "./quest-rows";

const SECOND = 1000;
const HOUR = 3600 * SECOND;

/** When a contract given at `at` ends: a whole second, as the game counts. */
export function expiryOf(
	at: Date,
	hours: number | null | undefined
): Date | null {
	if (!hours) {
		return null;
	}
	const end = at.getTime() + hours * HOUR;
	return new Date(Math.floor(end / SECOND) * SECOND);
}

/** Its time ran out at or before `at`. */
export const isOver = (pq: { expiresAt?: Date | null }, at: Date): boolean =>
	Boolean(pq.expiresAt && pq.expiresAt <= at);

/** Query part for the ones not over at `at`; rows without a limit match. */
export const notOver = (at: Date) => ({ expiresAt: { $not: { $lte: at } } });

/** Closes the ones whose time ran out; returns the ones still open. */
export async function expireOver(
	ctx: EventCtx,
	owner: QuestOwner,
	active: readonly ActiveQuest[],
	at: Date
): Promise<ActiveQuest[]> {
	const over = active.filter((a) => isOver(a.pq, at));
	if (over.length > 0) {
		await PlayerQuestModel.updateMany(
			{
				_id: { $in: over.map((a) => a.pq._id) },
				status: QUEST_STATUS.active,
			},
			{ $set: { status: QUEST_STATUS.expired } },
			{ session: ctx.session }
		);
		ctx.touch(owner.steamId, "quests");
	}
	return active.filter((a) => !isOver(a.pq, at));
}

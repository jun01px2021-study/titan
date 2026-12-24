// The server-side drop check: when a player finds a quest, and which one.
import {
	GameQuestDefModel,
	GameQuestStateModel,
	PlayerQuestModel,
	ProfileModel,
	QuestModel,
} from "@hype/db";
import { QUESTS } from "@hype/game-contract";

import type { EventCtx } from "../core/registry";
import type { ClientSession, ObjectId } from "../core/types";
import { settleFull } from "./quest-complete";
import { offerQuest } from "./quest-offers";
import {
	loadActive,
	QUEST_STATUS,
	type QuestOwner,
	questLimit,
} from "./quest-rows";
import { MS } from "./quest-values";

/* ------------------------------- quest pool -------------------------------- */

/** A random enabled quest the player does not hold (optionally of a gamemode type). */
export async function pickQuest(
	ctx: EventCtx,
	exclude: readonly ObjectId[],
	type: { eq?: string; ne?: string } | null
): Promise<{
	_id: ObjectId;
	description: string;
	points: number;
	reward: number;
} | null> {
	const { session } = ctx;
	const defFilter: Record<string, unknown> = {
		code: { $ne: "" },
		retired: { $ne: true },
	};
	if (type?.eq !== undefined) {
		defFilter.type = type.eq;
	} else if (type?.ne !== undefined) {
		defFilter.type = { $ne: type.ne };
	}
	const defs = await GameQuestDefModel.find(
		defFilter,
		{ code: 1, questId: 1 },
		{ session }
	)
		.limit(5000)
		.lean<{ code: string; questId: ObjectId }[]>();
	const codes = new Map(defs.map((d) => [String(d.questId), d.code]));
	const excluded = new Set(exclude.map(String));
	const ids = defs
		.map((d) => d.questId)
		.filter((id) => !excluded.has(String(id)));
	if (ids.length === 0) {
		return null;
	}
	const at = ctx.occurredAt;
	const enabled = await QuestModel.find(
		{
			$and: [
				{ $or: [{ startsAt: null }, { startsAt: { $lte: at } }] },
				{ $or: [{ endsAt: null }, { endsAt: { $gt: at } }] },
			],
			_id: { $in: ids },
			enabled: true,
			points: { $gt: 0 },
			removedAt: null,
		},
		{ description: 1, dropWeight: 1, filter: 1, points: 1, reward: 1 },
		{ session }
	)
		.sort({ _id: 1 })
		.lean<
			{
				_id: ObjectId;
				description?: string;
				dropWeight?: number | null;
				filter?: unknown;
				points?: number;
				reward?: number;
			}[]
		>();
	const q = await offerQuest(
		ctx,
		enabled,
		(row) => codes.get(String(row._id)) ?? ""
	);
	return (
		q && {
			_id: q._id,
			description: q.description ?? "",
			points: q.points ?? 0,
			reward: q.reward ?? 0,
		}
	);
}

export async function insertQuest(
	owner: QuestOwner,
	questId: ObjectId,
	at: Date,
	session: ClientSession
): Promise<ObjectId> {
	const [doc] = await PlayerQuestModel.create(
		[
			{
				pinned: false,
				progress: 0,
				questId,
				receivedAt: at,
				status: QUEST_STATUS.active,
				steamId: owner.steamId,
				userId: owner.userId,
			},
		],
		{ session }
	);
	return doc?._id as ObjectId;
}

/* ------------------------------- drop check -------------------------------- */

/** The player's limit when the drop is checked, read in its transaction. */
async function dropLimit(
	owner: QuestOwner,
	at: Date,
	session: ClientSession
): Promise<number> {
	const profile = await ProfileModel.findOne(
		{ userId: owner.userId },
		{ plusUntil: 1 },
		{ session }
	).lean<{ plusUntil?: Date | null }>();
	return questLimit(profile?.plusUntil, at);
}

export interface DropResult {
	dropped: number;
	replaced: number;
}

/**
 * Legacy `Timer_DropQuests` + `T_CheckQuests`: one new quest every 3 h while
 * fewer than the player's limit are active (5, or 8 with Titan+: `questLimit`;
 * `lastDropAt` only moves when a quest dropped, so a
 * completion frees a slot at the next check), and every active quest of a
 * retired definition is replaced. Idempotent: guarded by `lastDropAt`.
 * Quests already at their goal complete first (`settleFull`), so a full one is
 * paid, not retired, and its slot is free for this drop.
 */
export async function dropCheck(
	ctx: EventCtx,
	owner: QuestOwner,
	at: Date
): Promise<DropResult> {
	const { session } = ctx;
	const result: DropResult = { dropped: 0, replaced: 0 };
	const all = await loadActive(owner, session);
	const settled = await settleFull(ctx, owner, all);
	const active = all.filter((a) => !settled.has(String(a.pq._id)));
	const held = active.map((a) => a.pq.questId);
	let activeCount = active.length;
	for (const a of active) {
		if (!a.def?.retired) {
			continue;
		}
		// biome-ignore lint/performance/noAwaitInLoops: sequential picks must not repeat a quest
		const next = await pickQuest(ctx, held, null);
		await PlayerQuestModel.updateOne(
			{ _id: a.pq._id, status: QUEST_STATUS.active },
			{ $set: { status: QUEST_STATUS.retired } },
			{ session }
		);
		activeCount -= 1;
		if (next) {
			await insertQuest(owner, next._id, at, session);
			held.push(next._id);
			activeCount += 1;
		}
		result.replaced += 1;
	}
	const state = await GameQuestStateModel.findOne(
		{ userId: owner.userId },
		{ lastDropAt: 1 },
		{ session }
	).lean<{ lastDropAt?: Date | null }>();
	const lastDropAt = state?.lastDropAt ?? null;
	const due =
		!lastDropAt ||
		at.getTime() - lastDropAt.getTime() >= QUESTS.dropIntervalSeconds * MS;
	if (due && activeCount < (await dropLimit(owner, at, session))) {
		const next = await pickQuest(ctx, held, null);
		if (next) {
			const claimed = await GameQuestStateModel.updateOne(
				{ lastDropAt, userId: owner.userId },
				{
					$set: { lastDropAt: at, steamId: owner.steamId },
					$setOnInsert: { milestone: 0 },
				},
				{ session, upsert: !state }
			);
			if (claimed.modifiedCount + claimed.upsertedCount > 0) {
				await insertQuest(owner, next._id, at, session);
				result.dropped = 1;
			}
		}
	}
	if (result.dropped + result.replaced > 0) {
		ctx.touch(owner.steamId, "quests");
		ctx.notice(owner.steamId, "quests.dropped", result);
	}
	return result;
}

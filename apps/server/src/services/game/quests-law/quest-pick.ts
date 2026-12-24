// Which new daily contract (quest) a player gets, and the row it becomes: the
// pool, the pick, and what one drop brings. The ones only for Titan+ members
// (#370) are a pool of their own. Used by ./quests.ts and ./quest-drops.ts.
import { GameQuestDefModel, PlayerQuestModel, QuestModel } from "@hype/db";
import { GROUP_SCOPES, QUESTS } from "@hype/game-contract";

import {
	type QuestSponsorRow,
	takePlace,
	withoutClosedSponsored,
} from "../../sponsored-quests/offers";
import type { EventCtx } from "../core/registry";
import type { ClientSession, ObjectId } from "../core/types";
import { expiryOf } from "./quest-expiry";
import { offerQuest } from "./quest-offers";
import { QUEST_STATUS, type QuestOwner } from "./quest-rows";
import { plusWords, sponsorWords } from "./quest-text";

/** The quests that are on at `at`, of one player or of a group (#196). */
export const openAt = (at: Date) => ({
	$and: [
		{ $or: [{ startsAt: null }, { startsAt: { $lte: at } }] },
		{ $or: [{ endsAt: null }, { endsAt: { $gt: at } }] },
	],
	enabled: true,
	points: { $gt: 0 },
	removedAt: null,
});

/**
 * The quests that can drop at `at`, for normal and Titan+ ones alike. A group
 * fills its own together, so nobody gets one of those. Rows from before
 * `scope` have none and are for one player.
 */
export const droppableAt = (at: Date) => ({
	...openAt(at),
	scope: { $nin: [...GROUP_SCOPES] },
});

interface PickedQuest {
	_id: ObjectId;
	description: string;
	points: number;
	rarity: string | null;
	reward: number;
	timeLimitHours: number | null;
}

/** A random enabled quest the player does not hold (optionally of a gamemode type). */
export async function pickQuest(
	ctx: EventCtx,
	exclude: readonly ObjectId[],
	{
		plusOnly,
		type,
	}: {
		/** True: only the ones for Titan+ members. False: none of them. */
		plusOnly: boolean;
		type?: { eq?: string; ne?: string } | null;
	}
): Promise<PickedQuest | null> {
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
	const enabled = await QuestModel.find(
		{
			...droppableAt(ctx.occurredAt),
			_id: { $in: ids },
			plusOnly: plusOnly ? true : { $ne: true },
		},
		{
			description: 1,
			dropWeight: 1,
			filter: 1,
			points: 1,
			rarity: 1,
			reward: 1,
			sponsor: 1,
			timeLimitHours: 1,
		},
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
				rarity?: string | null;
				reward?: number;
				sponsor?: QuestSponsorRow | null;
				timeLimitHours?: number | null;
			}[]
		>();
	const q = await offerQuest(
		ctx,
		await withoutClosedSponsored(ctx, enabled),
		(row) => codes.get(String(row._id)) ?? ""
	);
	// Its place is taken here: whoever picks one gives it to the player.
	if (q?.sponsor && !(await takePlace(ctx, q.sponsor))) {
		return null;
	}
	return (
		q && {
			_id: q._id,
			description: sponsorWords(
				plusWords(q.description ?? "", plusOnly),
				q.sponsor
			),
			points: q.points ?? 0,
			rarity: q.rarity ?? null,
			reward: q.reward ?? 0,
			timeLimitHours: q.timeLimitHours ?? null,
		}
	);
}

/** Gives a player a contract; the clock of one with a time limit starts now. */
export async function insertQuest(
	owner: QuestOwner,
	quest: Pick<PickedQuest, "_id" | "timeLimitHours">,
	at: Date,
	session: ClientSession
): Promise<ObjectId> {
	const expiresAt = expiryOf(at, quest.timeLimitHours);
	const [doc] = await PlayerQuestModel.create(
		[
			{
				...(expiresAt && { expiresAt }),
				pinned: false,
				progress: 0,
				questId: quest._id,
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

/** How many running contracts a player holds, of each kind. */
export interface HeldCount {
	normal: number;
	plus: number;
}

/**
 * What one drop brings (#370). Without Titan+: a normal contract while fewer
 * than 5 are held. With Titan+: one for members only, up to 3, and a normal
 * one as well while fewer than 5 of those are held; 8 together at most. When
 * no Titan+ one is left to give, normal ones fill its place (#1548).
 */
export async function dropPicks(
	ctx: EventCtx,
	held: readonly ObjectId[],
	{ normal, plus }: HeldCount,
	member: boolean
): Promise<PickedQuest[]> {
	const limit = member ? QUESTS.maxActivePlus : QUESTS.maxActive;
	const free = limit - normal - plus;
	const picks: PickedQuest[] = [];
	if (free <= 0) {
		return picks;
	}
	if (member && plus < QUESTS.plus.maxHeld) {
		const next = await pickQuest(ctx, held, { plusOnly: true });
		if (next) {
			picks.push(next);
		}
	}
	if (picks.length === 0 || (free > 1 && normal < QUESTS.maxActive)) {
		const next = await pickQuest(ctx, held, { plusOnly: false });
		if (next) {
			picks.push(next);
		}
	}
	return picks;
}

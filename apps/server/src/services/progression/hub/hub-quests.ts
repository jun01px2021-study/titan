// The quests of the hub: the player's active Titan Law quests (the same
// read as the game's `quests` snapshot section, so the site and the HUD show
// the same quests, rewards and drop timer) with the report counts. One whose
// time ran out is left out, before the game's next drop check closes it.

import type { ContractsHub, HubContract } from "@hype/contracts/contracts-hub";
import { mongoose, QuestReportModel } from "@hype/db";
import { isoOrNull } from "@hype/db/lib/created-at";

import { isOver } from "../../game/quests-law/quest-expiry";
import type { QuestOwner } from "../../game/quests-law/quest-rows";
import {
	loadQuestsSection,
	type QuestProfile,
} from "../../game/quests-law/quests";
import { moduleDescriptions, questCard } from "./hub-parts";

const fromUnix = (s: number | null) => (s === null ? null : new Date(s * 1000));

/** Reports per quest, and the quests this player reported. */
async function reportCounts(questIds: string[], owner: QuestOwner) {
	if (questIds.length === 0) {
		return { mine: new Set<string>(), total: new Map<string, number>() };
	}
	const ids = questIds.map((id) => new mongoose.Types.ObjectId(id));
	const [totals, mine] = await Promise.all([
		QuestReportModel.aggregate<{ _id: unknown; n: number }>([
			{ $match: { questId: { $in: ids } } },
			{ $group: { _id: "$questId", n: { $sum: 1 } } },
		]),
		QuestReportModel.find(
			{
				$or: [{ userId: owner.userId }, { steamId: owner.steamId }],
				questId: { $in: ids },
			},
			{ questId: 1 }
		).lean(),
	]);
	return {
		mine: new Set(mine.map((r) => String(r.questId))),
		total: new Map(totals.map((t) => [String(t._id), t.n])),
	};
}

/** When the next quest drops (null: every slot is full, or it drops at the next check). */
function nextDrop(
	held: number,
	max: number,
	nextDropAt: number | null,
	now: Date
): string | null {
	if (held >= max || nextDropAt === null) {
		return null;
	}
	const at = fromUnix(nextDropAt);
	return at && at > now ? at.toISOString() : null;
}

export async function heldQuests(
	owner: QuestOwner,
	profile: QuestProfile,
	now: Date
): Promise<{ cards: HubContract[]; quests: ContractsHub["quests"] }> {
	const section = await loadQuestsSection(owner, profile, now);
	const items = section.items.filter(
		(q) => !isOver({ expiresAt: fromUnix(q.expiresAt) }, now)
	);
	const [descriptions, reports] = await Promise.all([
		moduleDescriptions(items.map((q) => q.code)),
		reportCounts(
			items.map((q) => q.questId),
			owner
		),
	]);
	const cards = items.map((q) =>
		questCard(q, descriptions, {
			deadline: isoOrNull(fromUnix(q.expiresAt)),
			reportedByMe: reports.mine.has(q.questId),
			reports: reports.total.get(q.questId) ?? 0,
			startedAt: isoOrNull(fromUnix(q.receivedAt)),
		})
	);
	return {
		cards,
		quests: {
			max: section.max,
			nextDropAt: nextDrop(cards.length, section.max, section.nextDropAt, now),
		},
	};
}

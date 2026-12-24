// The quests of the hub: the player's active Titan Law quests (the same
// read as the game's `quests` snapshot section, so the site and the HUD show
// the same quests, rewards and drop timer) with the report counts. One whose
// time ran out is left out, before the game's next drop check closes it.

import type { ContractsHub, HubContract } from "@hype/contracts/contracts-hub";
import { mongoose, QuestModel, QuestReportModel } from "@hype/db";
import { isoOrNull } from "@hype/db/lib/created-at";

import { isOver } from "../../game/quests-law/quest-expiry";
import type { QuestOwner } from "../../game/quests-law/quest-rows";
import { sponsorPrefix } from "../../game/quests-law/quest-text";
import {
	loadQuestsSection,
	type QuestProfile,
} from "../../game/quests-law/quests";
import type { QuestSponsorRow } from "../../sponsored-quests/offers";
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

/** The sponsors of the sponsored ones among these quests (#174). */
async function sponsorsOf(
	questIds: string[]
): Promise<Map<string, QuestSponsorRow>> {
	if (questIds.length === 0) {
		return new Map();
	}
	const rows = await QuestModel.find(
		{ _id: { $in: questIds }, sponsor: { $ne: null } },
		{ sponsor: 1 }
	).lean<{ _id: unknown; sponsor: QuestSponsorRow }[]>();
	return new Map(rows.map((row) => [String(row._id), row.sponsor]));
}

/** The card names the sponsor itself: its words do not have to. */
const withoutPrefix = (text: string, sponsor: QuestSponsorRow | undefined) => {
	const prefix = sponsor ? sponsorPrefix(sponsor) : "";
	return prefix && text.startsWith(prefix) ? text.slice(prefix.length) : text;
};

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
	const questIds = items.map((q) => q.questId);
	const [descriptions, reports, sponsors] = await Promise.all([
		moduleDescriptions(items.map((q) => q.code)),
		reportCounts(questIds, owner),
		sponsorsOf(questIds),
	]);
	const cards = items.map((q) => {
		const sponsor = sponsors.get(q.questId);
		const description = withoutPrefix(q.description, sponsor);
		return questCard({ ...q, description }, descriptions, {
			deadline: isoOrNull(fromUnix(q.expiresAt)),
			reportedByMe: reports.mine.has(q.questId),
			reports: reports.total.get(q.questId) ?? 0,
			startedAt: isoOrNull(fromUnix(q.receivedAt)),
			...(sponsor && {
				rewards: [{ amount: sponsor.cents, kind: "credits" as const }],
				sponsor: { href: sponsor.href, name: sponsor.name },
			}),
		});
	});
	return {
		cards,
		quests: {
			max: section.max,
			nextDropAt: nextDrop(cards.length, section.max, section.nextDropAt, now),
		},
	};
}

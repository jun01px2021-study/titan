// Sponsored quests as the API sends them: the staff page and the sponsor's own
// list read the same shape.
import type { SponsoredQuestSummary } from "@hype/contracts/sponsored-quests";
import { SponsoredQuestModel } from "@hype/db";

import { questNotFound } from "./errors";
import { heldPlaces, type SponsoredQuestDoc } from "./money";
import { sponsorOf } from "./sponsors";

const iso = (date: Date | null | undefined) => date?.toISOString() ?? null;

/** One summary per row, in the same order. */
export async function toSummaries(
	rows: readonly SponsoredQuestDoc[]
): Promise<SponsoredQuestSummary[]> {
	// Only a quest that still holds credits can have places to count.
	const held = await heldPlaces(
		rows.flatMap((row) => (row.questId && !row.settledAt ? [row.questId] : []))
	);
	return rows.map((row) => ({
		closedAt: iso(row.closedAt),
		completions: row.completions,
		createdAt: row.createdAt.toISOString(),
		description: row.description,
		durationDays: row.durationDays,
		endsAt: iso(row.endsAt),
		escrowCents: row.escrowCents,
		goal: row.goal,
		held: held.get(String(row.questId)) ?? 0,
		id: String(row._id),
		kind: row.kind,
		objective: row.objective,
		paidCents: row.paidCents,
		player: { name: row.userName || "Player", steamId: row.steamId },
		poolCents: row.poolCents,
		publishedAt: iso(row.publishedAt),
		refundedCents: row.refundedCents,
		review: row.review?.reviewedAt
			? {
					reason: row.review.reason ?? "",
					reviewedAt: row.review.reviewedAt.toISOString(),
					reviewer: row.review.reviewerName ?? "",
				}
			: null,
		rewardCents: row.rewardCents,
		slots: row.slots,
		sponsor: sponsorOf(row),
		status: row.status,
	}));
}

/** The summary of one quest, read now. */
export async function summaryOf(
	id: SponsoredQuestDoc["_id"]
): Promise<SponsoredQuestSummary> {
	const row = await SponsoredQuestModel.findById(id).lean<SponsoredQuestDoc>();
	const [summary] = row ? await toSummaries([row]) : [];
	if (!summary) {
		throw questNotFound();
	}
	return summary;
}

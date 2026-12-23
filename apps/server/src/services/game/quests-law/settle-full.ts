// Completes and pays the daily contracts that sit at or over their goal for
// players who are not in game (titantf/titan#1434). In game the drop check
// does the same (`settleFull`, ./quest-complete.ts); this covers the stored rows in
// one go: progress imported from Titan 2 could already be over the goal.
// Run by src/scripts/settle-full-quests.ts.
import { PlayerQuestModel, QuestModel } from "@hype/db";

import { runSiteAction, SiteActionError } from "../core/site-ctx";
import type { ObjectId } from "../core/types";
import { settleFull } from "./quest-complete";
import { QUEST_STATUS } from "./quest-rows";

export interface SettleFullReport {
	/** Players whose payment failed; a new run tries them again. */
	failed: { error: string; userId: string }[];
	/** Active contracts at or over their goal when the run started. */
	full: number;
	/** Of `full`: rows of players who never signed in (paid at their first join). */
	noAccount: number;
	/** Contracts completed and paid by this run (0 on a dry run). */
	paid: number;
	/** Players with a full contract. */
	players: number;
}

interface FullRow {
	_id: ObjectId;
	questId: ObjectId;
	steamId: string;
	userId?: ObjectId | null;
}

const FULL_ROW = { questId: 1, steamId: 1, userId: 1 } as const;

/**
 * Every active row at or over its goal, one indexed read per quest. One that
 * staff changed since counts with the goal its player got (`held`, #1699).
 */
async function fullRows(): Promise<FullRow[]> {
	const quests = await QuestModel.find(
		{ points: { $gt: 0 } },
		{ points: 1 }
	).lean<{ _id: ObjectId; points: number }[]>();
	const rows = await PlayerQuestModel.find(
		{
			$expr: { $gte: ["$progress", "$held.points"] },
			"held.points": { $gt: 0 },
			status: QUEST_STATUS.active,
		},
		FULL_ROW
	).lean<FullRow[]>();
	for (const quest of quests) {
		const goal = Math.trunc(quest.points);
		if (goal < 1) {
			continue;
		}
		// biome-ignore lint/performance/noAwaitInLoops: a one-off, one quest at a time keeps the load low
		const found = await PlayerQuestModel.find(
			{
				held: null,
				progress: { $gte: goal },
				questId: quest._id,
				status: QUEST_STATUS.active,
			},
			FULL_ROW
		).lean<FullRow[]>();
		rows.push(...found);
	}
	return rows;
}

/**
 * Dry run unless `apply`. Safe to run twice or next to a live server: each
 * row is claimed by its active status in the transaction that pays it.
 */
export async function settleFullQuests(
	apply: boolean
): Promise<SettleFullReport> {
	const rows = await fullRows();
	const byUser = new Map<string, FullRow>();
	for (const row of rows) {
		if (row.userId) {
			byUser.set(String(row.userId), row);
		}
	}
	const report: SettleFullReport = {
		failed: [],
		full: rows.length,
		noAccount: rows.filter((r) => !r.userId).length,
		paid: 0,
		players: new Set(rows.map((r) => String(r.userId ?? r.steamId))).size,
	};
	if (!apply) {
		return report;
	}
	for (const [userId, row] of byUser) {
		try {
			// biome-ignore lint/performance/noAwaitInLoops: one short transaction per player
			const settled = await runSiteAction(
				{
					ledgerRef: { id: row._id, type: "PlayerQuest" },
					type: "site.quests.settle",
					userId,
				},
				(ctx) =>
					settleFull(ctx, {
						steamId: ctx.steamId as string,
						userId: ctx.userId as ObjectId,
					})
			);
			report.paid += settled.size;
		} catch (error) {
			report.failed.push({
				error: error instanceof SiteActionError ? error.code : String(error),
				userId,
			});
		}
	}
	return report;
}

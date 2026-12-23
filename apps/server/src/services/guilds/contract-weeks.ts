// Closing picked guild contract weeks: when a week ends its bars are frozen
// into `results` (the close job in jobs/pkg-guilds.ts, or the first read of
// last week's results), so last week's page never moves after that. The
// same transaction stores the guild's week score (week-scores.ts).
//
// Rewards: guild contracts have no reward amounts in the code or config
// (`ContractReward` is only a type), so closing a week grants nothing and
// writes nothing to the XP or currency ledgers.

import type { GuildContractLastWeek } from "@hype/contracts/guild-contracts";
import { WEEK_MS, weekStart } from "@hype/contracts/guilds-week";
import { GuildContractWeekModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import {
	type Bar,
	barsFrom,
	iso,
	pointsOf,
	toDtos,
	type WeekLean,
	weekRow,
} from "./contract-bars";
import { shareGuildContracts } from "./contract-news";
import { logGuildEvent } from "./events";
import { loadGuildByTag, requireMember } from "./guards";
import { guildRivalResult, guildTrophies } from "./rivals";
import { guildWeekResults, recordGuildWeekScore } from "./week-scores";

/** Ended weeks closed per job run. */
const CLOSE_BATCH = 200;

/**
 * Freeze an ended week's bars once (guarded on `closedAt`). The call that
 * closes it also logs each picked contract that finished with a medal.
 */
async function closeWeek(week: WeekLean, nowMs: number): Promise<WeekLean> {
	const end = week.weekStart.getTime() + WEEK_MS;
	const raw = await pointsOf(week, end);
	const bars = barsFrom(week, raw);
	const results = week.picks.flatMap((p) => {
		const bar = bars.get(String(p.contractId));
		return bar ? [{ ...bar, contractId: p.contractId }] : [];
	});
	const closed = await withTransaction(async (session) => {
		const row = await GuildContractWeekModel.findOneAndUpdate(
			{ _id: week._id, closedAt: null },
			{ $set: { closedAt: new Date(nowMs), results } },
			{ returnDocument: "after", session }
		).lean<WeekLean>();
		if (!row) {
			return null;
		}
		// The week's score, from the same points that froze the bars.
		await recordGuildWeekScore(week, raw, session);
		for (const pick of week.picks) {
			const medal = bars.get(String(pick.contractId))?.medal;
			if (medal) {
				// biome-ignore lint/performance/noAwaitInLoops: a transaction runs one operation at a time
				await logGuildEvent(
					week.guildId,
					"contract_done",
					{ contract: pick.name, medal },
					session
				);
			}
		}
		await shareGuildContracts(week, bars, nowMs, session);
		return row;
	});
	// Someone else closed it first: theirs is the frozen one.
	return (
		closed ??
		(await GuildContractWeekModel.findById(week._id).lean<WeekLean>()) ??
		week
	);
}

/** The close job: freeze every ended week not closed yet. */
export async function closeEndedGuildContractWeeks(
	nowMs = Date.now(),
	signal?: AbortSignal
): Promise<number> {
	const rows = await GuildContractWeekModel.find({
		closedAt: null,
		weekStart: { $lte: new Date(weekStart(nowMs) - WEEK_MS) },
	})
		.sort({ weekStart: 1, _id: 1 })
		.limit(CLOSE_BATCH)
		.lean<WeekLean[]>();
	let closed = 0;
	for (const row of rows) {
		if (signal?.aborted) {
			break;
		}
		// biome-ignore lint/performance/noAwaitInLoops: one week at a time keeps the database load flat and honours the abort signal
		await closeWeek(row, nowMs);
		closed += 1;
	}
	return closed;
}

/**
 * GET /:tag/contracts/last-week: last week's frozen bars, the guild's place,
 * score and best member (week-scores.ts), and its rivalry and the trophies
 * that week won (rivals.ts), members only.
 */
export async function guildContractLastWeek(
	tag: string,
	viewerId: string,
	nowMs = Date.now()
): Promise<GuildContractLastWeek> {
	const guild = await loadGuildByTag(tag);
	await requireMember(guild, viewerId);
	const start = weekStart(nowMs) - WEEK_MS;
	let week = await weekRow(guild._id, start);
	if (week && !week.closedAt) {
		week = await closeWeek(week, nowMs);
	}
	const bars = new Map<string, Bar>(
		(week?.results ?? []).map((r) => {
			const { contractId, ...bar } = r;
			return [String(contractId), bar];
		})
	);
	const [contracts, scores, rival, trophies] = await Promise.all([
		week ? toDtos(week, bars) : [],
		guildWeekResults(guild._id, start, viewerId),
		guildRivalResult(guild._id, start),
		guildTrophies(guild._id, start),
	]);
	return {
		contracts,
		rival,
		scores,
		trophies,
		weekEnd: iso(start + WEEK_MS),
		weekStart: iso(start),
	};
}

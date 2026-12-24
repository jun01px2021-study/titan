// Counter batches the server still holds for a player (`BUDGET_HELD`,
// budget-hold.ts). The game keeps held points in its own count, but only for
// as long as the player stays connected: after a map change or a move to
// another server a contract would show fewer points than the player made. A
// full snapshot lists them, so the game counts them again until
// `counters.settled` (#1945).
import { GameEventModel } from "@hype/db";
import {
	countersDelta,
	makeEventId,
	type SnapshotResponse,
} from "@hype/game-contract";

import { BUDGET_HOLD_HOURS, HELD_CODE } from "./budget-text";

export type HeldCounters = NonNullable<SnapshotResponse["held"]>;

/** Batches in one answer, the oldest first: they are applied first. */
const HELD_LIMIT = 500;
const HOUR_MS = 3_600_000;

interface CounterEntry {
	delta: number;
	key: string;
}

interface HeldCounterRow {
	extra?: {
		held?: { env?: { payload?: { counters?: CounterEntry[] } } | null };
	} | null;
	installId: string;
	seq: number;
}

/** One batch; a key that is in it twice counts once, with both amounts. */
function sumByKey(entries: readonly CounterEntry[]): Record<string, number> {
	const counters: Record<string, number> = {};
	for (const { delta, key } of entries) {
		counters[key] = (counters[key] ?? 0) + delta;
	}
	return counters;
}

/**
 * Runs with every full snapshot: the partial index `{ steamId, code }` of
 * game_events holds only the held rows, so it reads no others.
 */
export async function heldCountersOf(
	steamId: string,
	now: Date
): Promise<HeldCounters> {
	// An hour more than the hold: the job may give a row up a little late.
	const since = new Date(now.getTime() - (BUDGET_HOLD_HOURS + 1) * HOUR_MS);
	const rows = await GameEventModel.find(
		{
			code: HELD_CODE,
			receivedAt: { $gte: since },
			status: "rejected",
			steamId,
			type: countersDelta.type,
		},
		{ "extra.held.env.payload.counters": 1, installId: 1, seq: 1 }
	)
		.sort({ receivedAt: 1, seq: 1 })
		.limit(HELD_LIMIT)
		.lean<HeldCounterRow[]>();
	return rows.flatMap(({ extra, installId, seq }) => {
		const entries = extra?.held?.env?.payload?.counters ?? [];
		return entries.length > 0
			? [{ counters: sumByKey(entries), eventId: makeEventId(installId, seq) }]
			: [];
	});
}

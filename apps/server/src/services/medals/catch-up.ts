// The daily medal catch-up (#226): the medals no single write earns (years
// with Titan, a rule that changed) and any the live hooks missed
// (./sync-soon.ts), for every player of Titan 3. Anyone who comes back later
// is synced when they sign in or join a server (jobs/stream/medal-routes.ts).
import { setTimeout as sleep } from "node:timers/promises";

import { type mongoose, UserModel } from "@hype/db";

import { logEvent } from "../../lib/request-log";
import { syncMedalItems } from "./items";

export interface MedalCatchUpResult {
	failed: number;
	granted: number;
	players: number;
}

/** The accounts with a Titan 3 number (they signed in or played since launch). */
export async function titan3PlayerIds(): Promise<mongoose.Types.ObjectId[]> {
	// `$type` as in the partial unique index, so the query can use it. Through
	// the driver: Mongoose's types do not know "number" as a `$type`.
	const rows = await UserModel.collection
		.find<{ _id: mongoose.Types.ObjectId }>(
			{ titan3Number: { $type: "number" } },
			{ projection: { _id: 1 } }
		)
		.toArray();
	return rows.map((row) => row._id);
}

/**
 * `sync` for every player of Titan 3, one at a time, with a pause as long as
 * each one took, so it never uses more than half of one connection. Stops when
 * `signal` aborts; a player that fails is logged as `action` and skipped.
 */
export async function eachTitan3Player(
	signal: AbortSignal,
	action: string,
	sync: (userId: mongoose.Types.ObjectId) => Promise<void>
): Promise<{ failed: number; players: number }> {
	const result = { failed: 0, players: 0 };
	for (const userId of await titan3PlayerIds()) {
		if (signal.aborted) {
			break;
		}
		const started = Date.now();
		try {
			// biome-ignore lint/performance/noAwaitInLoops: one player at a time on purpose
			await sync(userId);
			result.players += 1;
		} catch (error) {
			result.failed += 1;
			logEvent("warn", { action, userId: String(userId) }, error);
		}
		await sleep(Date.now() - started);
	}
	return result;
}

/**
 * Every player of Titan 3 gets the medals they are missing. A run that is cut
 * short starts over the next day (a player who has their medals costs reads
 * only).
 */
export async function catchUpMedals(
	signal: AbortSignal
): Promise<MedalCatchUpResult> {
	let granted = 0;
	const done = await eachTitan3Player(
		signal,
		"medals.sync_failed",
		async (userId) => {
			const synced = await syncMedalItems(userId);
			granted += synced.granted;
		}
	);
	return { ...done, granted };
}
